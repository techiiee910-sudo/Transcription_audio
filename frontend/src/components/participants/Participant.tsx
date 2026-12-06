import { memo } from "react";
import { cn } from "@/lib/utils";
import { initials, speakerTone } from "@/components/transcript/SpeakerLabel";
import type { Participant as ParticipantType } from "@/types/meeting";

export const ParticipantItem = memo(function ParticipantItem({
  participant,
  speaking,
}: {
  participant: ParticipantType;
  speaking?: boolean;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors",
        speaking ? "bg-accent/70" : "hover:bg-secondary/80",
      )}
    >
      <span
        className={cn(
          "relative flex size-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ring-1 ring-black/5 dark:ring-white/10",
          speakerTone(participant.id),
        )}
      >
        {initials(participant.name)}
        {speaking ? (
          <span className="animate-pulse-live absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-live ring-2 ring-card" />
        ) : null}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{participant.name}</span>
      {participant.isHost ? (
        <span className="rounded-md border border-border/80 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
          Host
        </span>
      ) : null}
    </li>
  );
});
