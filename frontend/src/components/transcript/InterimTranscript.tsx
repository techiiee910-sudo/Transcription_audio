import { memo } from "react";
import { useInterimSegments } from "@/hooks/useTranscript";
import { SpeakerLabel } from "./SpeakerLabel";
import { useMeetingStore } from "@/store/meetingStore";
import { CAPTION_CARET_CLASSES, CAPTION_TEXT_CLASSES, useDisplayStore } from "@/store/displayStore";
import { cn } from "@/lib/utils";

/** Isolated high-frequency region — the only part that rerenders per keystroke of audio. */
export const InterimTranscript = memo(function InterimTranscript() {
  const segments = useInterimSegments();
  const isCapturing = useMeetingStore((s) => s.isCapturing);
  const me = useMeetingStore((s) => s.me);
  const fontSize = useDisplayStore((s) => s.fontSize);

  // If there are no interim segments yet, provide instant visual feedback to remove perceived delay
  if (segments.length === 0) {
    return (
      <div className="space-y-3 pt-5" aria-live="polite" aria-atomic="false">
        <article>
          {isCapturing && me && (
            <SpeakerLabel speakerId={me.id} name={me.name} className="mb-1.5 opacity-70" />
          )}
          <p className={cn("pl-8 text-muted-foreground/70", CAPTION_TEXT_CLASSES[fontSize])}>
            <span className="animate-pulse flex items-center gap-2">
              <span
                className={cn(
                  "animate-caret inline-block bg-live rounded-full",
                  CAPTION_CARET_CLASSES[fontSize],
                )}
              />
              <span>Listening...</span>
            </span>
          </p>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-5" aria-live="polite" aria-atomic="false">
      {segments.map((segment) => (
        <article
          key={segment.speakerId}
          className="rounded-2xl border border-live/20 bg-live/[0.045] px-4 py-3.5 shadow-xs backdrop-blur-xs transition-colors"
        >
          <SpeakerLabel
            speakerId={segment.speakerId}
            name={segment.speakerName}
            className="mb-2 opacity-85"
          />
          <p
            className={cn(
              "ml-3.5 border-l-2 border-live/60 pl-4 font-medium text-[var(--interim)] selection:bg-live/20",
              CAPTION_TEXT_CLASSES[fontSize],
            )}
          >
            {segment.text}
            <span
              className={cn(
                "animate-caret ml-1.5 inline-block rounded-full bg-live",
                CAPTION_CARET_CLASSES[fontSize],
              )}
            />
          </p>
        </article>
      ))}
    </div>
  );
});
