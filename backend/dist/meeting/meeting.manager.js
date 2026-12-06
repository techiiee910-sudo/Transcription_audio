/** Keep empty room transcripts alive for 10 minutes so Wi-Fi drops don't wipe history. */
const EMPTY_SESSION_TTL_MS = 10 * 60 * 1000;
export class MeetingManager {
    meetingService;
    sessions = new Map();
    cleanupTimers = new Map();
    constructor(meetingService) {
        this.meetingService = meetingService;
    }
    cancelCleanup(meetingId) {
        const timer = this.cleanupTimers.get(meetingId);
        if (timer) {
            clearTimeout(timer);
            this.cleanupTimers.delete(meetingId);
        }
    }
    getOrCreateSession(meetingId) {
        this.cancelCleanup(meetingId);
        let session = this.sessions.get(meetingId);
        if (!session) {
            const meeting = this.meetingService.getMeeting(meetingId);
            session = {
                meeting,
                participants: new Map(),
                transcripts: [],
            };
            this.sessions.set(meetingId, session);
        }
        return session;
    }
    addParticipant(meetingId, participant) {
        const session = this.getOrCreateSession(meetingId);
        session.participants.set(participant.id, participant);
        return Array.from(session.participants.values());
    }
    removeParticipant(meetingId, participantId) {
        const session = this.sessions.get(meetingId);
        if (!session)
            return [];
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
    getParticipants(meetingId) {
        const session = this.sessions.get(meetingId);
        if (!session)
            return [];
        return Array.from(session.participants.values());
    }
    addTranscript(meetingId, line) {
        const session = this.getOrCreateSession(meetingId);
        session.transcripts.push(line);
    }
    getTranscripts(meetingId) {
        const session = this.sessions.get(meetingId);
        return session?.transcripts || [];
    }
    clearTranscripts(meetingId) {
        const session = this.sessions.get(meetingId);
        if (session) {
            session.transcripts = [];
        }
    }
}
