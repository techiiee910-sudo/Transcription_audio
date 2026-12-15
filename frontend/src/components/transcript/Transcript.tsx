import { useTranscriptLineIds } from "@/hooks/useTranscript";
import { useDisplayStore } from "@/store/displayStore";
import { cn } from "@/lib/utils";
import { InterimTranscript } from "./InterimTranscript";
import { TranscriptLineItem } from "./TranscriptLine";

export function Transcript() {
  const lineIds = useTranscriptLineIds();
  const presentationMode = useDisplayStore((s) => s.presentationMode);
  const fontSize = useDisplayStore((s) => s.fontSize);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        className={cn(
          "scroll-fade h-full overflow-y-auto overscroll-contain touch-pan-y",
          presentationMode ? "px-6 py-8 md:px-14 md:py-10" : "px-5 py-6 md:px-8",
        )}
      >
        <div
          className={cn(
            "mx-auto pb-[30vh]",
            presentationMode || fontSize === "xl" || fontSize === "2xl" ? "max-w-5xl" : "max-w-3xl",
          )}
        >
          {lineIds.map((id, index) => (
            <TranscriptLineItem key={id} id={id} index={index} />
          ))}
          <InterimTranscript />
        </div>
      </div>
      {/* Soft gradient veil so scrolling lines glide behind the floating control dock */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-background via-background/70 to-transparent"
        aria-hidden
      />
    </div>
  );
}
