import { Meeting, Participant } from "../types/websocket.js";
import { ActiveSession } from "./meeting.types.js";
import { MeetingService } from "./meeting.service.js";

/** Keep empty room transcripts alive for 10 minutes so Wi-Fi drops don't wipe history. */
const EMPTY_SESSION_TTL_MS = 10 * 60 * 1000;

export class MeetingManager {
  private sessions = new Map<string, ActiveSession>();
  private cleanupTimers = new Map<string, NodeJS.Timeout>();

  constructor(private meetingService: MeetingService) {}

  private cancelCleanup(meetingId: string) {
    const timer = this.cleanupTimers.get(meetingId);
    if (timer) {
      clearTimeout(timer);
      this.cleanupTimers.delete(meetingId);
    }
  }

  getOrCreateSession(meetingId: string): ActiveSession {
    this.cancelCleanup(meetingId);
    let session = this.sessions.get(meetingId);
    if (!session) {
      const meeting = this.meetingService.getMeeting(meetingId) as Meeting;
      session = {
        meeting,
        participants: new Map<string, Participant>(),
        transcripts: [],
      };
      this.sessions.set(meetingId, session);
    }
    return session;
  }

  addParticipant(meetingId: string, participant: Participant): Participant[] {
    const session = this.getOrCreateSession(meetingId);
    session.participants.set(participant.id, participant);
    return Array.from(session.participants.values());
  }

  removeParticipant(meetingId: string, participantId: string): Participant[] {
    const session = this.sessions.get(meetingId);
    if (!session) return [];
    session.participants.delete(participantId);
    if (session.participants.size === 0) {
      this.cancelCleanup(meetingId);
      const timer = setTimeout(() => {
        const current = this.sessions.get(meetingId);
        if (current && current.participants.size === 0) {
          this.sessions.delete(meetingId);
        }
        this.cleanupTimers.delete(meetingId);
      }, EMPTY_SESSION_TTL_MS);
      this.cleanupTimers.set(meetingId, timer);
      return [];
    }
    return Array.from(session.participants.values());
  }

  getParticipants(meetingId: string): Participant[] {
    const session = this.sessions.get(meetingId);
    if (!session) return [];
    return Array.from(session.participants.values());
  }

  addTranscript(meetingId: string, line: import("../types/websocket.js").TranscriptLine) {
    const session = this.getOrCreateSession(meetingId);
    session.transcripts.push(line);
  }

  getTranscripts(meetingId: string): import("../types/websocket.js").TranscriptLine[] {
    const session = this.sessions.get(meetingId);
    return session?.transcripts || [];
  }

  clearTranscripts(meetingId: string) {
    const session = this.sessions.get(meetingId);
    if (session) {
      session.transcripts = [];
    }
  }
}
