import { WebSocket } from "ws";
import { WSEvent } from "../types/websocket.js";
import { createClient, LiveTranscriptionEvents } from "@deepgram/sdk";
import { env } from "../config/env.js";
const MAX_CONNECTING_AUDIO_CHUNKS = 500;
const DEEPGRAM_KEEPALIVE_INTERVAL_MS = 4000;
const PREWARM_IDLE_TIMEOUT_MS = 90_000;
const WS_HEARTBEAT_INTERVAL_MS = 15_000;
/** Keep short & medium pauses on the same line; start a new line only after a 5 s pause. */
const LONG_PAUSE_FLUSH_MS = 5000;
const DEFAULT_LANGUAGE = "en";
const ALLOWED_LANGUAGES = new Set(["en", "en-IN", "en-US", "en-GB", "multi"]);
function sanitizeLanguage(lang) {
    return lang && ALLOWED_LANGUAGES.has(lang) ? lang : DEFAULT_LANGUAGE;
}
function appendTranscriptText(existing, incoming) {
    const next = incoming.trim();
    if (!next)
        return existing;
    if (!existing)
        return next;
    return /^[,.;:!?]/.test(next) ? `${existing}${next}` : `${existing} ${next}`;
}
export class MeetingSocketHandler {
    connectionManager;
    meetingManager;
    meetingService;
    transcriptProcessor;
    activeParticipants = new Map();
    deepgram = env.DEEPGRAM_API_KEY
        ? createClient(env.DEEPGRAM_API_KEY)
        : null;
    // Maps WebSocket to a Deepgram LiveClient
    deepgramClients = new Map();
    // Tracks sockets currently in active "live" capture mode (vs pre-warmed waiting mode)
    liveSockets = new Set();
    // Auto-closes unused pre-warmed streams if the host stays in waiting room too long
    warmIdleTimers = new Map();
    // Buffers locked-in words until a speech pause (speech_final / UtteranceEnd)
    speakerBuffers = new Map();
    // Tracks last broadcast interim text per socket to avoid redundant WS frames
    lastInterimTexts = new Map();
    // Buffers audio chunks while Deepgram is connecting (readyState === 0)
    audioChunkBuffers = new Map();
    // KeepAlive timers + last audio timestamp so silent pauses never drop Deepgram WS
    keepAliveIntervals = new Map();
    lastAudioTimestamps = new Map();
    // Mock transcript interval references when DEEPGRAM_API_KEY is absent
    mockIntervals = new Map();
    // WebSocket ping/pong liveness timers to detect dropped Wi-Fi sockets promptly
    heartbeatTimers = new Map();
    // Long-pause timers so small/medium pauses stay on the same line until a real pause
    longPauseTimers = new Map();
    // Language selected per speaker WebSocket + active Deepgram stream language
    speakerLanguages = new Map();
    streamLanguages = new Map();
    constructor(connectionManager, meetingManager, meetingService, transcriptProcessor) {
        this.connectionManager = connectionManager;
        this.meetingManager = meetingManager;
        this.meetingService = meetingService;
        this.transcriptProcessor = transcriptProcessor;
    }
    handleConnection(ws, _req) {
        console.log("[socket] New WebSocket connection established (Deepgram mode)");
        let isAlive = true;
        ws.on("pong", () => {
            isAlive = true;
        });
        const heartbeat = setInterval(() => {
            if (ws.readyState !== WebSocket.OPEN)
                return;
            if (!isAlive) {
                console.warn("[socket] Heartbeat timeout; terminating dead socket.");
                clearInterval(heartbeat);
                this.heartbeatTimers.delete(ws);
                ws.terminate();
                return;
            }
            isAlive = false;
            ws.ping();
        }, WS_HEARTBEAT_INTERVAL_MS);
        this.heartbeatTimers.set(ws, heartbeat);
        ws.on("message", (rawMessage, isBinary) => {
            // 1. Handle Binary Audio Chunks
            if (isBinary) {
                this.handleAudioChunk(ws, rawMessage);
                return;
            }
            // 2. Handle JSON Control Messages
            try {
                const message = JSON.parse(rawMessage.toString());
                this.handleControlMessage(ws, message);
            }
            catch (err) {
                console.error("[socket] Failed to parse control frame:", err);
                ws.send(JSON.stringify({ type: WSEvent.ERROR, message: "Invalid message frame" }));
            }
        });
        ws.on("close", () => {
            this.handleCleanup(ws);
        });
        ws.on("error", (err) => {
            console.error("[socket] Connection error:", err);
            this.handleCleanup(ws);
        });
    }
    handleControlMessage(ws, message) {
        switch (message.type) {
            case WSEvent.JOIN: {
                const { meetingId, participant } = message;
                console.log(`[socket] Participant ${participant.name} joining room: ${meetingId}`);
                // Register in connection manager
                this.connectionManager.joinRoom(meetingId, ws);
                this.activeParticipants.set(ws, { meetingId, participant });
                // Add to meeting session
                const roster = this.meetingManager.addParticipant(meetingId, participant);
                const meeting = this.meetingService.getMeeting(meetingId);
                // Sync state back to new connection
                if (meeting) {
                    ws.send(JSON.stringify({ type: WSEvent.MEETING_STATE, meeting }));
                }
                // Send existing transcript history
                const history = this.meetingManager.getTranscripts(meetingId);
                if (history.length > 0) {
                    ws.send(JSON.stringify({ type: WSEvent.TRANSCRIPT_HISTORY, lines: history }));
                }
                // Broadcast participant list to room
                this.connectionManager.broadcastToRoom(meetingId, {
                    type: WSEvent.PARTICIPANTS,
                    participants: roster,
                });
                // Pre-warm Deepgram for the host (or resume live immediately on reconnect)
                if (participant.isHost && this.deepgram) {
                    this.ensureDeepgramConnection(ws, meetingId, participant, meeting?.status === "live");
                }
                break;
            }
            case WSEvent.WARM_STREAM: {
                const info = this.activeParticipants.get(ws);
                if (message.language) {
                    this.speakerLanguages.set(ws, sanitizeLanguage(message.language));
                }
                if (info && this.deepgram) {
                    this.ensureDeepgramConnection(ws, info.meetingId, info.participant, this.liveSockets.has(ws));
                }
                break;
            }
            case WSEvent.LEAVE: {
                this.handleCleanup(ws);
                break;
            }
            case WSEvent.STATUS_CHANGED: {
                const { meetingId, status, language } = message;
                console.log(`[socket] Meeting ${meetingId} status changed to: ${status}`);
                if (language) {
                    this.speakerLanguages.set(ws, sanitizeLanguage(language));
                }
                const info = this.activeParticipants.get(ws);
                if (status === "live" && info) {
                    this.liveSockets.add(ws);
                    this.ensureDeepgramConnection(ws, meetingId, info.participant, true);
                }
                else if (status === "waiting" && info) {
                    // User paused recording. Flush pending transcript and close Deepgram.
                    this.liveSockets.delete(ws);
                    this.stopTranscription(ws);
                }
                this.meetingService.updateMeetingStatus(meetingId, status);
                this.connectionManager.broadcastToRoom(meetingId, {
                    type: WSEvent.STATUS_CHANGED,
                    status,
                });
                break;
            }
            case WSEvent.TRANSCRIPT_INTERIM: {
                this.connectionManager.broadcastToRoom(message.meetingId, message, ws);
                break;
            }
            case WSEvent.TRANSCRIPT_FINAL: {
                this.meetingManager.addTranscript(message.meetingId, message.line);
                this.connectionManager.broadcastToRoom(message.meetingId, message, ws);
                break;
            }
            case WSEvent.TRANSCRIPT_CLEAR: {
                console.log(`[socket] Meeting ${message.meetingId} transcript cleared by host.`);
                this.meetingManager.clearTranscripts(message.meetingId);
                this.connectionManager.broadcastToRoom(message.meetingId, {
                    type: WSEvent.TRANSCRIPT_CLEAR,
                });
                break;
            }
        }
    }
    handleAudioChunk(ws, chunk) {
        const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        if (bufferChunk.byteLength === 0)
            return;
        if (!this.liveSockets.has(ws))
            return;
        const dgClient = this.deepgramClients.get(ws);
        if (!dgClient)
            return;
        this.lastAudioTimestamps.set(ws, Date.now());
        const readyState = dgClient.getReadyState();
        // 1 = OPEN in standard WebSockets
        if (readyState === 1) {
            dgClient.send(bufferChunk);
        }
        else if (readyState === 0) {
            // 0 = CONNECTING. Buffer the chunks to prevent dropping the first second of speech.
            const chunks = this.audioChunkBuffers.get(ws) || [];
            if (chunks.length >= MAX_CONNECTING_AUDIO_CHUNKS) {
                chunks.shift();
            }
            chunks.push(bufferChunk);
            this.audioChunkBuffers.set(ws, chunks);
        }
    }
    emitInterim(ws, meetingId, participant, text) {
        const trimmed = text.trim();
        if (!trimmed)
            return;
        if (this.lastInterimTexts.get(ws) === trimmed)
            return;
        this.lastInterimTexts.set(ws, trimmed);
        const interimSeg = this.transcriptProcessor.formatInterim(participant.id, participant.name, trimmed);
        this.connectionManager.broadcastToRoom(meetingId, {
            type: WSEvent.TRANSCRIPT_INTERIM,
            segment: interimSeg,
        });
    }
    clearLongPauseTimer(ws) {
        const timer = this.longPauseTimers.get(ws);
        if (timer) {
            clearTimeout(timer);
            this.longPauseTimers.delete(ws);
        }
    }
    scheduleLongPauseFlush(ws, meetingId, participant, resetExisting) {
        if (!resetExisting && this.longPauseTimers.has(ws))
            return;
        this.clearLongPauseTimer(ws);
        const timer = setTimeout(() => {
            this.longPauseTimers.delete(ws);
            this.flushSpeakerBuffer(ws, meetingId, participant);
        }, LONG_PAUSE_FLUSH_MS);
        this.longPauseTimers.set(ws, timer);
    }
    flushSpeakerBuffer(ws, meetingId, participant) {
        this.clearLongPauseTimer(ws);
        const buffer = (this.speakerBuffers.get(ws) || "").trim();
        this.speakerBuffers.set(ws, "");
        this.lastInterimTexts.delete(ws);
        if (!buffer)
            return;
        const finalLine = this.transcriptProcessor.formatFinal(participant.id, participant.name, buffer);
        this.meetingManager.addTranscript(meetingId, finalLine);
        this.connectionManager.broadcastToRoom(meetingId, {
            type: WSEvent.TRANSCRIPT_FINAL,
            line: finalLine,
        });
    }
    clearWarmIdleTimer(ws) {
        const idleTimer = this.warmIdleTimers.get(ws);
        if (idleTimer) {
            clearTimeout(idleTimer);
            this.warmIdleTimers.delete(ws);
        }
    }
    scheduleWarmIdleTimer(ws) {
        this.clearWarmIdleTimer(ws);
        const timer = setTimeout(() => {
            if (!this.liveSockets.has(ws)) {
                this.stopTranscription(ws);
            }
        }, PREWARM_IDLE_TIMEOUT_MS);
        this.warmIdleTimers.set(ws, timer);
    }
    ensureDeepgramConnection(ws, meetingId, participant, isLive) {
        if (!this.deepgram) {
            if (isLive && !this.mockIntervals.has(ws)) {
                console.warn("DEEPGRAM_API_KEY is not set. Falling back to mock transcription.");
                this.startMockTranscriptLoop(ws, meetingId, participant);
            }
            return;
        }
        const requestedLanguage = this.speakerLanguages.get(ws) ?? DEFAULT_LANGUAGE;
        const existing = this.deepgramClients.get(ws);
        const existingLanguage = this.streamLanguages.get(ws);
        const readyState = existing?.getReadyState();
        // Reuse an already-open or connecting pre-warmed Deepgram socket immediately if language matches
        if (existing && existingLanguage === requestedLanguage && (readyState === 0 || readyState === 1)) {
            if (isLive) {
                this.clearWarmIdleTimer(ws);
                console.log(`[transcription] Reusing pre-warmed Deepgram stream for ${participant.name} (state=${readyState})`);
            }
            else {
                this.scheduleWarmIdleTimer(ws);
            }
            return;
        }
        // Ensure any stale client is cleaned up before opening a fresh one
        this.stopTranscription(ws);
        if (isLive) {
            this.liveSockets.add(ws);
        }
        console.log(`[transcription] ${isLive ? "Starting" : "Pre-warming"} Deepgram stream for ${participant.name} (lang=${requestedLanguage})`);
        const dgConnection = this.deepgram.listen.live({
            model: "nova-3",
            language: requestedLanguage,
            smart_format: true,
            interim_results: true,
            endpointing: 800,
            utterance_end_ms: 1500,
            filler_words: false,
            punctuate: true,
            encoding: "linear16",
            sample_rate: 16000,
            channels: 1,
        });
        this.deepgramClients.set(ws, dgConnection);
        this.streamLanguages.set(ws, requestedLanguage);
        this.lastAudioTimestamps.set(ws, Date.now());
        if (!isLive) {
            this.scheduleWarmIdleTimer(ws);
        }
        const keepAliveTimer = setInterval(() => {
            if (this.deepgramClients.get(ws) !== dgConnection) {
                clearInterval(keepAliveTimer);
                return;
            }
            const lastAudio = this.lastAudioTimestamps.get(ws) ?? 0;
            if (dgConnection.getReadyState() === 1 && Date.now() - lastAudio >= 3500) {
                dgConnection.keepAlive();
            }
        }, DEEPGRAM_KEEPALIVE_INTERVAL_MS);
        this.keepAliveIntervals.set(ws, keepAliveTimer);
        dgConnection.on(LiveTranscriptionEvents.Open, () => {
            console.log(`[transcription] Deepgram connection opened for ${participant.name}`);
            // Flush any audio chunks we buffered while connecting
            const chunks = this.audioChunkBuffers.get(ws) || [];
            if (chunks.length > 0) {
                console.log(`[transcription] Flushing ${chunks.length} buffered audio chunks`);
                for (const chunk of chunks) {
                    dgConnection.send(chunk);
                }
                this.audioChunkBuffers.delete(ws);
            }
        });
        dgConnection.on(LiveTranscriptionEvents.Transcript, (data) => {
            // Ignore late events if this stream was already stopped/replaced
            if (this.deepgramClients.get(ws) !== dgConnection)
                return;
            const transcript = data.channel.alternatives[0]?.transcript || "";
            let buffer = this.speakerBuffers.get(ws) || "";
            // Ignore completely empty heartbeat packets
            if (!transcript && !data.speech_final)
                return;
            if (data.is_final || data.speech_final) {
                if (transcript) {
                    buffer = appendTranscriptText(buffer, transcript);
                    this.speakerBuffers.set(ws, buffer);
                }
                const trimmedBuffer = buffer.trim();
                if (!trimmedBuffer)
                    return;
                // Only split immediately on very long monologues at sentence boundaries;
                // otherwise keep same line across small/medium pauses until LONG_PAUSE_FLUSH_MS.
                const endsWithSentencePunctuation = /[.?!]["')\]]*$/.test(trimmedBuffer);
                if (trimmedBuffer.length >= 450 && endsWithSentencePunctuation) {
                    this.flushSpeakerBuffer(ws, meetingId, participant);
                }
                else {
                    this.emitInterim(ws, meetingId, participant, trimmedBuffer);
                    this.scheduleLongPauseFlush(ws, meetingId, participant, Boolean(transcript));
                }
            }
            else {
                // Speaker is actively talking — cancel any pending pause flush and update same line
                if (transcript) {
                    this.clearLongPauseTimer(ws);
                }
                const currentGuess = appendTranscriptText(buffer, transcript);
                this.emitInterim(ws, meetingId, participant, currentGuess);
            }
        });
        dgConnection.on(LiveTranscriptionEvents.UtteranceEnd, () => {
            if (this.deepgramClients.get(ws) !== dgConnection)
                return;
            const buffer = (this.speakerBuffers.get(ws) || "").trim();
            if (buffer) {
                this.scheduleLongPauseFlush(ws, meetingId, participant, false);
            }
        });
        dgConnection.on(LiveTranscriptionEvents.Error, (err) => {
            console.error(`[transcription] Deepgram error for ${participant.name}:`, err);
        });
        dgConnection.on(LiveTranscriptionEvents.Close, () => {
            console.log(`[transcription] Deepgram connection closed for ${participant.name}`);
            if (this.deepgramClients.get(ws) === dgConnection) {
                this.deepgramClients.delete(ws);
                this.clearWarmIdleTimer(ws);
                const timer = this.keepAliveIntervals.get(ws);
                if (timer) {
                    clearInterval(timer);
                    this.keepAliveIntervals.delete(ws);
                }
            }
        });
    }
    startMockTranscriptLoop(ws, meetingId, participant) {
        const phrases = [
            "Hello, testing the Deepgram real-time API.",
            "Deepgram uses ultra-low latency WebSockets.",
            "The voice input is streamed as PCM audio chunks.",
            "This provides a fully managed real-time transcription out of the box.",
            "You can configure your DEEPGRAM_API_KEY in the backend .env file.",
        ];
        let phraseIndex = 0;
        const interval = setInterval(() => {
            const sentence = phrases[phraseIndex % phrases.length];
            phraseIndex++;
            const words = sentence.split(" ");
            let stepIdx = 1;
            const stepTimer = setInterval(() => {
                if (stepIdx <= words.length) {
                    const interimText = words.slice(0, stepIdx).join(" ");
                    this.connectionManager.broadcastToRoom(meetingId, {
                        type: WSEvent.TRANSCRIPT_INTERIM,
                        segment: this.transcriptProcessor.formatInterim(participant.id, participant.name, interimText),
                    });
                    stepIdx++;
                }
                else {
                    clearInterval(stepTimer);
                    const finalLine = this.transcriptProcessor.formatFinal(participant.id, participant.name, sentence, 0.95);
                    this.meetingManager.addTranscript(meetingId, finalLine);
                    this.connectionManager.broadcastToRoom(meetingId, {
                        type: WSEvent.TRANSCRIPT_FINAL,
                        line: finalLine,
                    });
                }
            }, 200);
        }, 4500);
        this.mockIntervals.set(ws, interval);
    }
    stopTranscription(ws) {
        this.clearLongPauseTimer(ws);
        this.clearWarmIdleTimer(ws);
        this.liveSockets.delete(ws);
        const info = this.activeParticipants.get(ws);
        if (info) {
            this.flushSpeakerBuffer(ws, info.meetingId, info.participant);
        }
        const keepAliveTimer = this.keepAliveIntervals.get(ws);
        if (keepAliveTimer) {
            clearInterval(keepAliveTimer);
            this.keepAliveIntervals.delete(ws);
        }
        this.lastAudioTimestamps.delete(ws);
        const dgClient = this.deepgramClients.get(ws);
        if (dgClient) {
            try {
                if (dgClient.getReadyState() === 1) {
                    dgClient.finalize();
                }
                dgClient.requestClose();
            }
            catch {
                /* ignore close errors */
            }
            this.deepgramClients.delete(ws);
            this.streamLanguages.delete(ws);
            this.speakerBuffers.delete(ws);
            this.lastInterimTexts.delete(ws);
            this.audioChunkBuffers.delete(ws);
        }
        const mockInterval = this.mockIntervals.get(ws);
        if (mockInterval) {
            clearInterval(mockInterval);
            this.mockIntervals.delete(ws);
        }
    }
    handleCleanup(ws) {
        const heartbeat = this.heartbeatTimers.get(ws);
        if (heartbeat) {
            clearInterval(heartbeat);
            this.heartbeatTimers.delete(ws);
        }
        this.stopTranscription(ws);
        const info = this.activeParticipants.get(ws);
        if (!info)
            return;
        const { meetingId, participant } = info;
        console.log(`[socket] Cleaning up connection for ${participant.name}`);
        // Leave connection room
        this.connectionManager.leaveRoom(ws);
        this.activeParticipants.delete(ws);
        this.speakerLanguages.delete(ws);
        // Update meeting roster
        const roster = this.meetingManager.removeParticipant(meetingId, participant.id);
        // Broadcast updated participant roster
        this.connectionManager.broadcastToRoom(meetingId, {
            type: WSEvent.PARTICIPANTS,
            participants: roster,
        });
    }
}
