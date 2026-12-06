import { useEffect, useRef, type RefObject } from "react";
import { useTranscriptLineIds } from "@/hooks/useTranscript";
import { useMeetingStore } from "@/store/meetingStore";
import { useDisplayStore } from "@/store/displayStore";
import { cn } from "@/lib/utils";
import { InterimTranscript } from "./InterimTranscript";
import { TranscriptLineItem } from "./TranscriptLine";

/**
 * Keeps the live transcript scrolled to the latest spoken line without
 * forcing the parent Transcript or finalized lines to rerender on interim churn.
 */
function TranscriptAutoScroll({
  containerRef,
  anchorRef,
  autoFollowRef,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  anchorRef: RefObject<HTMLDivElement | null>;
  autoFollowRef: RefObject<boolean>;
}) {
  const lineCount = useMeetingStore((s) => s.lineIds.length);
  const interim = useMeetingStore((s) => s.interim);

  useEffect(() => {
    if (!autoFollowRef.current) return;
    const container = containerRef.current;
    const anchor = anchorRef.current;
    if (!container || !anchor) return;

    const containerRect = container.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    const overflow = anchorRect.bottom - (containerRect.bottom - 32);
    if (overflow > 0) {
      container.scrollTop += overflow;
    }
  }, [lineCount, interim, containerRef, anchorRef, autoFollowRef]);

  return null;
}

export function Transcript() {
  const lineIds = useTranscriptLineIds();
  const presentationMode = useDisplayStore((s) => s.presentationMode);
  const fontSize = useDisplayStore((s) => s.fontSize);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const autoFollowRef = useRef(true);

  const handleScroll = () => {
    const container = containerRef.current;
    const anchor = anchorRef.current;
    if (!container || !anchor) return;
    const containerRect = container.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    // Resume auto-follow if the live anchor is near or inside the visible bottom area
    autoFollowRef.current = anchorRect.bottom <= containerRect.bottom + 140;
  };

  return (
    <div className="relative h-full">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className={cn(
          "scroll-fade h-full overflow-y-auto",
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
          <div ref={anchorRef} className="h-1" aria-hidden />
        </div>
        <TranscriptAutoScroll
          containerRef={containerRef}
          anchorRef={anchorRef}
          autoFollowRef={autoFollowRef}
        />
      </div>
      {/* Soft gradient veil so scrolling lines glide behind the floating control dock */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-background via-background/70 to-transparent"
        aria-hidden
      />
    </div>
  );
}
