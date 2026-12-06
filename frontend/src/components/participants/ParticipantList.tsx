import { Users } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import type { Participant } from "@/types/meeting";
import { useMeetingStore } from "@/store/meetingStore";
import { ParticipantItem } from "./Participant";

export function ParticipantList({
  participants,
  speakingIds,
}: {
  participants: Participant[];
  speakingIds?: string[];
}) {
  const storeSpeakingIds = useMeetingStore(useShallow((s) => Object.keys(s.interim)));
  const activeSpeakingIds = speakingIds ?? storeSpeakingIds;

  return (
    <section aria-label="Participants" className="flex h-full flex-col justify-between p-4">
      <div>
        <header className="mb-3 flex items-center justify-between px-1 text-muted-foreground">
          <div className="flex items-center gap-2">
            <Users className="size-3.5 text-signal" aria-hidden />
            <h2 className="font-mono text-[11px] font-semibold tracking-widest uppercase">
              In Room
            </h2>
          </div>
          <span className="rounded-full border border-border/80 bg-background/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground/80">
            {participants.length}
          </span>
        </header>
        <ul className="space-y-1">
          {participants.map((p) => (
            <ParticipantItem
              key={p.id}
              participant={p}
              speaking={activeSpeakingIds.includes(p.id)}
            />
          ))}
          {participants.length === 0 ? (
            <li className="px-2 py-1.5 text-sm text-muted-foreground">Just you so far.</li>
          ) : null}
        </ul>
      </div>

      <p className="border-t border-border/60 pt-3 text-[11px] leading-relaxed text-muted-foreground/75">
        Use <span className="font-semibold text-foreground/80">Present</span> for full-screen
        captions or <span className="font-semibold text-foreground/80">Share</span> to invite
        listeners.
      </p>
    </section>
  );
}
