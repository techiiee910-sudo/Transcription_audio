import type { Participant } from "@/types/meeting";
import type { ClientMessage, ConnectionState, ServerMessage } from "@/types/websocket";
import { WSEvent } from "@/types/websocket";

const WS_URL = import.meta.env["VITE_WS_URL"] as string | undefined;

const MAX_OFFLINE_AUDIO_CHUNKS = 500; // ~8 seconds at 16 ms/chunk
const MAX_WS_BUFFERED_BYTES = 512 * 1024;
const BASE_RECONNECT_MS = 500;
const MAX_RECONNECT_MS = 10_000;

export type MessageHandler = (message: ServerMessage) => void;
export type StateHandler = (state: ConnectionState) => void;

export interface Transport {
  send: (message: ClientMessage) => void;
  close: () => void;
}

interface TransportOptions {
  meetingId: string;
  participant: Participant;
  onMessage: MessageHandler;
  onState: StateHandler;
  onReconnect?: () => void;
}

/* ------------------------------------------------------------------ */
/* Real backend transport with auto-reconnect + offline audio buffer   */
/* ------------------------------------------------------------------ */

function createRealTransport(opts: TransportOptions): Transport {
  const baseUrl = (WS_URL ?? "").replace(/\/+$/, "");
  const wsEndpoint = `${baseUrl}/meetings/${opts.meetingId}`;

  let socket: WebSocket | null = null;
  let manuallyClosed = false;
  let hasOpenedOnce = false;
  let reconnectAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  let pendingAudio: ArrayBuffer[] = [];
  let pendingControls: ClientMessage[] = [];

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (manuallyClosed || reconnectTimer !== null) return;
    opts.onState("reconnecting");

    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
    const delay = isOffline
      ? 3000
      : Math.min(
          MAX_RECONNECT_MS,
          Math.round(BASE_RECONNECT_MS * Math.pow(1.6, reconnectAttempt) + Math.random() * 250),
        );
    if (!isOffline) {
      reconnectAttempt += 1;
    }

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (manuallyClosed) return;
    if (
      socket &&
      (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN)
    ) {
      return;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      scheduleReconnect();
      return;
    }

    opts.onState(hasOpenedOnce ? "reconnecting" : "connecting");

    const ws = new WebSocket(wsEndpoint);
    ws.binaryType = "arraybuffer";
    socket = ws;

    ws.onopen = () => {
      if (socket !== ws || manuallyClosed) {
        ws.close();
        return;
      }

      clearReconnectTimer();
      const isReconnect = hasOpenedOnce;
      hasOpenedOnce = true;
      reconnectAttempt = 0;

      opts.onState("open");

      // 1. Always register participant in room first
      ws.send(
        JSON.stringify({
          type: WSEvent.JOIN,
          meetingId: opts.meetingId,
          participant: opts.participant,
        }),
      );

      // 2. Let caller restore active stream state (e.g. STATUS_CHANGED "live") before flushing audio
      if (isReconnect) {
        opts.onReconnect?.();
      }

      // 3. Flush non-stop control messages before buffered audio
      const deferredWaiting: ClientMessage[] = [];
      if (pendingControls.length > 0) {
        const controls = pendingControls;
        pendingControls = [];
        for (const msg of controls) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (msg.type === WSEvent.STATUS_CHANGED && msg.status === "waiting") {
            deferredWaiting.push(msg);
          } else {
            ws.send(JSON.stringify(msg));
          }
        }
      }

      // 4. Flush buffered offline audio chunks
      if (pendingAudio.length > 0) {
        const chunks = pendingAudio;
        pendingAudio = [];
        for (const chunk of chunks) {
          if (ws.readyState !== WebSocket.OPEN) break;
          ws.send(chunk);
        }
      }

      // 5. Flush deferred stop/waiting status after offline audio finishes
      for (const msg of deferredWaiting) {
        if (ws.readyState !== WebSocket.OPEN) break;
        ws.send(JSON.stringify(msg));
      }
    };

    ws.onmessage = (event) => {
      if (socket !== ws) return;
      try {
        opts.onMessage(JSON.parse(event.data as string) as ServerMessage);
      } catch {
        /* ignore malformed frames */
      }
    };

    ws.onerror = () => {
      if (socket !== ws || manuallyClosed) return;
      if (!hasOpenedOnce) {
        opts.onState("error");
      }
    };

    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      if (manuallyClosed) {
        opts.onState("closed");
        return;
      }
      scheduleReconnect();
    };
  };

  const handleOffline = () => {
    if (manuallyClosed) return;
    if (socket) {
      const dead = socket;
      socket = null;
      dead.onopen = null;
      dead.onmessage = null;
      dead.onerror = null;
      dead.onclose = null;
      try {
        dead.close();
      } catch {
        /* ignore close errors */
      }
    }
    scheduleReconnect();
  };

  const handleOnline = () => {
    if (manuallyClosed) return;
    clearReconnectTimer();
    reconnectAttempt = 0;
    connect();
  };

  if (typeof window !== "undefined") {
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
  }

  connect();

  return {
    send(message) {
      if (manuallyClosed) return;

      if (message.type === WSEvent.LEAVE) {
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify(message));
        }
        return;
      }

      const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;
      if (socket && socket.readyState === WebSocket.OPEN && isOnline) {
        if (message.type === WSEvent.AUDIO_CHUNK) {
          if (socket.bufferedAmount > MAX_WS_BUFFERED_BYTES) {
            // Connection stalled on a silent network drop; switch to offline buffering & reconnect
            handleOffline();
          } else {
            socket.send(message.chunk);
            return;
          }
        } else {
          socket.send(JSON.stringify(message));
          return;
        }
      }

      if (message.type === WSEvent.AUDIO_CHUNK) {
        if (pendingAudio.length >= MAX_OFFLINE_AUDIO_CHUNKS) {
          pendingAudio.shift();
        }
        pendingAudio.push(message.chunk);
        return;
      }

      if (message.type === WSEvent.WARM_STREAM) {
        return;
      }

      if (message.type === WSEvent.STATUS_CHANGED) {
        pendingControls = pendingControls.filter((m) => m.type !== WSEvent.STATUS_CHANGED);
      }
      pendingControls.push(message);
    },
    close() {
      manuallyClosed = true;
      clearReconnectTimer();
      pendingAudio = [];
      pendingControls = [];
      if (typeof window !== "undefined") {
        window.removeEventListener("offline", handleOffline);
        window.removeEventListener("online", handleOnline);
      }
      if (socket) {
        const active = socket;
        socket = null;
        active.onopen = null;
        active.onmessage = null;
        active.onerror = null;
        active.onclose = null;
        active.close();
      }
      opts.onState("closed");
    },
  };
}

/* ------------------------------------------------------------------ */
/* Mock transport — cross-tab room sync + simulated transcripts        */
/* ------------------------------------------------------------------ */

const MOCK_SCRIPT = [
  "Alright, we're recording now — everyone should see this text appear live.",
  "The transcript streams in word by word, then locks in once it's final.",
  "Interim results show up lighter so you can tell them apart at a glance.",
  "Anyone on the shared link sees exactly the same conversation feed.",
  "Speaker labels group consecutive lines from the same person together.",
  "When we stop the microphone the session just pauses, nothing is lost.",
];

function createMockTransport(opts: TransportOptions): Transport {
  const channel =
    typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(`stt:${opts.meetingId}`) : null;

  let participants: Participant[] = [opts.participant];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let scriptIndex = 0;
  let closed = false;

  const emit = (message: ServerMessage) => opts.onMessage(message);
  const broadcast = (message: ServerMessage) => {
    channel?.postMessage(message);
    emit(message);
  };

  if (channel) {
    channel.onmessage = (
      event: MessageEvent<ServerMessage | { type: "PRESENCE"; participant: Participant }>,
    ) => {
      const data = event.data;
      if ((data as { type: string }).type === "PRESENCE") {
        const p = (data as { participant: Participant }).participant;
        if (!participants.some((x) => x.id === p.id)) {
          participants = [...participants, p];
          channel.postMessage({ type: WSEvent.PARTICIPANTS, participants });
          emit({ type: WSEvent.PARTICIPANTS, participants });
        }
        return;
      }
      const msg = data as ServerMessage;
      if (msg.type === WSEvent.PARTICIPANTS) {
        participants = msg.participants.some((p) => p.id === opts.participant.id)
          ? msg.participants
          : [...msg.participants, opts.participant];
      }
      emit(msg);
    };
  }

  setTimeout(() => {
    if (closed) return;
    opts.onState("open");
    emit({ type: WSEvent.PARTICIPANTS, participants });
    channel?.postMessage({ type: "PRESENCE", participant: opts.participant });
  }, 350);

  const streamNext = () => {
    if (closed) return;
    const sentence = MOCK_SCRIPT[scriptIndex % MOCK_SCRIPT.length]!;
    scriptIndex += 1;
    const words = sentence.split(" ");
    let i = 0;

    const step = () => {
      if (closed) return;
      i += 1;
      if (i <= words.length) {
        broadcast({
          type: WSEvent.TRANSCRIPT_INTERIM,
          segment: {
            speakerId: opts.participant.id,
            speakerName: opts.participant.name,
            text: words.slice(0, i).join(" "),
            timestamp: Date.now(),
          },
        });
        timer = setTimeout(step, 90 + Math.random() * 110);
        return;
      }
      broadcast({
        type: WSEvent.TRANSCRIPT_FINAL,
        line: {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          speakerId: opts.participant.id,
          speakerName: opts.participant.name,
          text: sentence,
          timestamp: Date.now(),
          confidence: 0.93 + Math.random() * 0.06,
        },
      });
      timer = setTimeout(streamNext, 900);
    };
    step();
  };

  return {
    send(message) {
      if (message.type === WSEvent.STATUS_CHANGED) {
        broadcast({ type: WSEvent.STATUS_CHANGED, status: message.status });
        if (message.status === "live" && !timer) streamNext();
        if (message.status !== "live" && timer) {
          clearTimeout(timer);
          timer = null;
        }
      }
      if (message.type === WSEvent.LEAVE) {
        participants = participants.filter((p) => p.id !== message.participantId);
        channel?.postMessage({ type: WSEvent.PARTICIPANTS, participants });
      }
      /* AUDIO_CHUNK frames are dropped by the mock backend. */
    },
    close() {
      closed = true;
      if (timer) clearTimeout(timer);
      channel?.close();
      opts.onState("closed");
    },
  };
}

export function createMeetingTransport(opts: TransportOptions): Transport {
  return WS_URL ? createRealTransport(opts) : createMockTransport(opts);
}

export const isMockBackend = !WS_URL;
