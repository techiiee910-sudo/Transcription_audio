import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { api } from "@/lib/api";
import { useDisplayStore } from "@/store/displayStore";
import { useMeetingStore } from "@/store/meetingStore";
import type { Participant } from "@/types/meeting";
import { WSEvent } from "@/types/websocket";
import { useAudioCapture } from "./useAudioCapture";
import { useWebSocket } from "./useWebSocket";

const NAME_KEY = "stt:name";
const HOST_KEY = "stt:host:";

const ADJECTIVES = ["Quick", "Calm", "Bright", "Keen", "Sharp"];
const NOUNS = ["Falcon", "Otter", "Cedar", "Ember", "Harbor"];

function randomName() {
  const a = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const n = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  return `${a} ${n}`;
}

/** Orchestrates loading the meeting, joining the socket and mic control. */
export function useMeeting(meetingId: string) {
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const meeting = useMeetingStore((s) => s.meeting);
  const status = useMeetingStore((s) => s.meeting?.status ?? "waiting");
  const connection = useMeetingStore((s) => s.connection);
  const participants = useMeetingStore((s) => s.participants);
  const isCapturing = useMeetingStore((s) => s.isCapturing);

  useEffect(() => {
    let cancelled = false;
    const store = useMeetingStore.getState();
    store.reset();
    setLoading(true);

    void api.getMeeting(meetingId).then((found) => {
      if (cancelled) return;
      if (!found) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const isHost = sessionStorage.getItem(HOST_KEY + meetingId) === "1";
      const name = localStorage.getItem(NAME_KEY) ?? randomName();
      localStorage.setItem(NAME_KEY, name);

      const me: Participant = {
        id: `p_${Math.random().toString(36).slice(2, 9)}`,
        name: isHost ? `${name} (you)` : `${name} (you)`,
        isHost,
        joinedAt: Date.now(),
      };
      useMeetingStore.getState().setMeeting(found);
      useMeetingStore.getState().setMe(me);
      setParticipant(me);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [meetingId]);

  const { send } = useWebSocket(participant ? meetingId : null, participant);

  const isLiveRef = useRef(false);
  const pendingChunksRef = useRef<Array<{ chunk: ArrayBuffer; sampleRate: number }>>([]);

  const {
    start: startMic,
    stop: stopMic,
    level,
    error: micError,
  } = useAudioCapture({
    onChunk: (chunk, sampleRate) => {
      if (!isLiveRef.current) {
        if (pendingChunksRef.current.length < 50) {
          pendingChunksRef.current.push({ chunk, sampleRate });
        }
        return;
      }
      send({ type: WSEvent.AUDIO_CHUNK, meetingId, chunk, sampleRate });
    },
  });

  const warmStream = useCallback(() => {
    const language = useDisplayStore.getState().language;
    send({ type: WSEvent.WARM_STREAM, meetingId, language });
  }, [meetingId, send]);

  const startConversation = useCallback(async () => {
    pendingChunksRef.current = [];
    const language = useDisplayStore.getState().language;
    // Pre-warm Deepgram in parallel while getUserMedia + AudioWorklet initialize
    send({ type: WSEvent.WARM_STREAM, meetingId, language });
    const success = await startMic();
    if (!success) {
      pendingChunksRef.current = [];
      return;
    }

    isLiveRef.current = true;
    const store = useMeetingStore.getState();
    store.setCapturing(true);
    store.setStatus("live");
    send({ type: WSEvent.STATUS_CHANGED, meetingId, status: "live", language });

    if (pendingChunksRef.current.length > 0) {
      for (const item of pendingChunksRef.current) {
        send({
          type: WSEvent.AUDIO_CHUNK,
          meetingId,
          chunk: item.chunk,
          sampleRate: item.sampleRate,
        });
      }
      pendingChunksRef.current = [];
    }
  }, [meetingId, send, startMic]);

  const stopConversation = useCallback(() => {
    isLiveRef.current = false;
    pendingChunksRef.current = [];
    stopMic();
    const store = useMeetingStore.getState();
    store.setCapturing(false);
    if (participant) {
      store.clearInterim(participant.id);
    }
    send({ type: WSEvent.STATUS_CHANGED, meetingId, status: "waiting" });
  }, [meetingId, participant, send, stopMic]);

  const clearConversation = useCallback(() => {
    useMeetingStore.getState().clearTranscript();
    send({ type: WSEvent.TRANSCRIPT_CLEAR, meetingId });
  }, [meetingId, send]);

  const isHost = participant?.isHost ?? false;

  const roster = useMemo(
    () => [...participants].sort((a, b) => Number(b.isHost) - Number(a.isHost)),
    [participants],
  );

  return {
    meeting,
    status,
    connection,
    participants: roster,
    loading,
    notFound,
    isHost,
    isCapturing,
    level,
    micError,
    startConversation,
    stopConversation,
    clearConversation,
    warmStream,
  };
}

export function markAsHost(meetingId: string) {
  sessionStorage.setItem(HOST_KEY + meetingId, "1");
}

/** Persist a human name so it appears in the live room's speaker labels. */
export function setHostName(name: string) {
  if (name.trim()) localStorage.setItem(NAME_KEY, name.trim());
}
