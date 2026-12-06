import { AudioLines } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Meeting, MeetingStatus } from "@/types/meeting";
import { MeetingStatus as MeetingStatusBadge } from "./MeetingStatus";
import { ShareButton } from "./ShareButton";
import { CaptionControls } from "./CaptionControls";
import { cn } from "@/lib/utils";

interface MeetingHeaderProps {
  meeting: Meeting | null;
  status: MeetingStatus;
  isHost: boolean;
  level: number;
  isCapturing: boolean;
}

export function MeetingHeader({ meeting, status, isHost, level, isCapturing }: MeetingHeaderProps) {
  return (
    <header className="shrink-0 border-b border-border/80 bg-card/80 px-3.5 py-2.5 shadow-xs backdrop-blur-xl md:px-6 md:py-3">
      {/* Row 1: Brand + Title/Visualizer + Status + Desktop Controls */}
      <div className="flex items-center gap-2.5 md:gap-3">
        {/* Logo / Home link */}
        <Link
          to="/"
          aria-label="LiveSpeak home"
          className="group flex shrink-0 items-center gap-2.5 text-foreground transition-opacity hover:opacity-85"
        >
          <span className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-signal to-signal/80 text-signal-foreground shadow-sm shadow-signal/25 ring-1 ring-white/15 transition-transform duration-150 group-hover:scale-[1.03]">
            <AudioLines className="size-4" aria-hidden />
          </span>
          <span className="hidden font-display text-[15px] font-bold tracking-tight sm:block">
            LiveSpeak
          </span>
        </Link>

        {/* Divider */}
        <div className="h-5 w-px shrink-0 bg-border" aria-hidden />

        {/* Meeting name (Desktop) / Title or Visualizer (Mobile) */}
        <div className="min-w-0 flex-1">
          {/* Desktop Title */}
          <h1
            className="hidden truncate font-display text-sm font-semibold text-foreground md:block md:text-base"
            title={meeting?.name ?? "Loading…"}
          >
            {meeting?.name ?? "Loading conversation…"}
          </h1>

          {/* Mobile: compact live visualizer when capturing, title when idle */}
          {isCapturing ? (
            <div className="flex h-7 items-center gap-1.5 md:hidden" aria-label="Microphone level">
              {Array.from({ length: 5 }).map((_, i) => {
                const multipliers = [0.45, 0.8, 1, 0.8, 0.45];
                const multiplier = multipliers[i] ?? 1;
                const isActive = level > 0.01;
                const normalizedLevel = isActive ? Math.max(0.2, level * 1.8) : 0;

                const height = isActive
                  ? Math.max(15, Math.min(100, normalizedLevel * multiplier * 100))
                  : 15;

                return (
                  <span
                    key={i}
                    style={{ height: `${height}%` }}
                    className={cn(
                      "w-1.5 rounded-full transition-[height] duration-75 ease-out",
                      isActive ? "bg-signal" : "bg-border/60",
                    )}
                  />
                );
              })}
            </div>
          ) : (
            <h1
              className="truncate font-display text-sm font-semibold text-foreground md:hidden"
              title={meeting?.name ?? "Loading…"}
            >
              {meeting?.name ?? "Loading…"}
            </h1>
          )}
        </div>

        {/* Desktop inline caption controls */}
        <CaptionControls className="hidden md:flex" />

        {/* Status pill */}
        <MeetingStatusBadge status={status} className="shrink-0" />

        {/* Share button — visible on all screen sizes before and after start */}
        {meeting && isHost && (
          <ShareButton meetingId={meeting.id} compactOnMobile className="h-8 shrink-0" />
        )}
      </div>

      {/* Row 2 (Mobile & small screens): dedicated spacious bar for A- / Size / A+ | Theme | Present */}
      <div className="mt-2.5 flex items-center border-t border-border/50 pt-2 md:hidden">
        <CaptionControls fullWidth />
      </div>
    </header>
  );
}
