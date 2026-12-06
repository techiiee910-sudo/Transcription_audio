import { memo } from "react";
import { useTranscriptLine, usePreviousSpeaker } from "@/hooks/useTranscript";
import { CAPTION_TEXT_CLASSES, useDisplayStore } from "@/store/displayStore";
import { cn } from "@/lib/utils";
import { SpeakerLabel } from "./SpeakerLabel";

/**
 * Subscribes to a single line only, so streaming interim updates
 * never rerender already-finalized lines.
 */
export const TranscriptLineItem = memo(function TranscriptLineItem({
  id,
  index,
}: {
  id: string;
  index: number;
}) {
  const line = useTranscriptLine(id);
  const previousSpeaker = usePreviousSpeaker(index);
  const fontSize = useDisplayStore((s) => s.fontSize);
  if (!line) return null;

  const showLabel = previousSpeaker !== line.speakerId;

  return (
    <article className={showLabel ? "pt-6 first:pt-0" : "pt-2"}>
      {showLabel ? (
        <SpeakerLabel
          speakerId={line.speakerId}
          name={line.speakerName}
          timestamp={line.timestamp}
          className="mb-2"
        />
      ) : null}
      <p
        className={cn(
          "animate-in fade-in duration-150 ease-out pl-8 pr-4 text-foreground/95 selection:bg-primary/20",
          CAPTION_TEXT_CLASSES[fontSize],
        )}
      >
        {line.text}
      </p>
    </article>
  );
});
