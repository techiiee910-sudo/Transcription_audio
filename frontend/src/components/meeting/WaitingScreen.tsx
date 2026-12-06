import { useState, useCallback } from "react";
import { ArrowUpRight, Check, Copy, Link2, Mic, Monitor, ShieldCheck, Zap } from "lucide-react";
import { meetingLink } from "@/lib/api";
import { useDisplayStore } from "@/store/displayStore";
import { cn } from "@/lib/utils";

interface WaitingScreenProps {
  meetingId: string;
  isHost: boolean;
}

const WAVE_HEIGHTS = [42, 76, 56, 94, 64, 84, 48];

/**
 * Fixed, non-scrolling centered bento stage scaled for comfortable mobile readability
 * and balanced desktop proportions.
 */
export function WaitingScreen({ meetingId, isHost }: WaitingScreenProps) {
  const [copied, setCopied] = useState(false);
  const theme = useDisplayStore((s) => s.theme);

  const handleCopy = useCallback(async () => {
    const link = meetingLink(meetingId);
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const el = document.createElement("textarea");
      el.value = link;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [meetingId]);

  const isHighContrast = theme === "high-contrast";

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 py-2 sm:px-8 sm:py-6">
      <div className="mx-auto w-full max-w-lg md:max-w-4xl">
        <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-12 md:items-stretch md:gap-5">
          {/* Hero Card */}
          <div className="flex flex-col items-center justify-between rounded-2xl border border-border/80 bg-card/90 p-4.5 text-center shadow-panel ring-1 ring-inset ring-white/40 backdrop-blur-xl sm:rounded-3xl sm:p-6 md:col-span-7 md:items-start md:p-7 md:text-left dark:ring-white/10">
            <div className="flex w-full flex-col items-center md:items-start">
              {/* Acoustic status strip */}
              <div className="mb-3 flex w-full items-center justify-between gap-2 sm:mb-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                  <span>Studio Online</span>
                </div>

                {/* Breathing acoustic waveform */}
                <div
                  className="flex h-6 items-center gap-1 rounded-full border border-border/70 bg-surface/90 px-2.5"
                  aria-hidden
                >
                  {WAVE_HEIGHTS.map((pct, i) => (
                    <span
                      key={i}
                      style={{
                        height: `${pct}%`,
                        animationDelay: `${i * 120}ms`,
                      }}
                      className="animate-studio-wave w-0.5 rounded-full bg-signal/80"
                    />
                  ))}
                </div>
              </div>

              {/* Bold Headline */}
              <h2 className="font-display text-[27px] leading-[1.12] font-bold tracking-tight text-foreground sm:text-[36px] md:text-[40px]">
                {isHost ? (
                  <>
                    Speak live. <span className="block text-signal">Stream every word.</span>
                  </>
                ) : (
                  <>
                    Live room <span className="block text-signal">standing by.</span>
                  </>
                )}
              </h2>

              <p className="mt-2 max-w-md text-[14px] leading-relaxed text-muted-foreground sm:mt-3 sm:text-[15px]">
                {isHost
                  ? "Hit Start below to turn your voice into live captions across every connected screen."
                  : "Connected to the room. Captions stream onto your screen as soon as the host speaks."}
              </p>
            </div>

            {/* Bottom Prompt Bar (desktop/tablet) */}
            <div className="mt-5 hidden w-full items-center gap-2.5 border-t border-border/60 pt-4 text-xs text-muted-foreground sm:flex">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-signal/12 text-signal">
                <Mic className="size-3.5" aria-hidden />
              </span>
              <span>
                {isHost ? (
                  <>
                    Use <strong className="font-semibold text-foreground">Start</strong> in the dock
                    below to open your mic.
                  </>
                ) : (
                  <>Waiting for the host to begin audio capture.</>
                )}
              </span>
            </div>
          </div>

          {/* Right / Bottom Column: Broadcast Pass + 3-Tile Bento Specs */}
          <div className="flex flex-col gap-3 sm:gap-4 md:col-span-5">
            {isHost ? (
              <div
                className={cn(
                  "relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl p-4 text-center shadow-lift sm:rounded-3xl sm:p-5 md:text-left",
                  isHighContrast
                    ? "border-2 border-foreground bg-card text-foreground"
                    : "border border-white/10 bg-[oklch(0.16_0.032_264)] text-white",
                )}
              >
                {!isHighContrast && (
                  <div
                    className="pointer-events-none absolute -top-12 -right-12 size-40 rounded-full bg-signal/35 blur-2xl"
                    aria-hidden
                  />
                )}

                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "font-mono text-[11px] font-semibold tracking-widest uppercase",
                        isHighContrast ? "text-foreground/80" : "text-white/65",
                      )}
                    >
                      Broadcast Pass
                    </span>
                    <ArrowUpRight
                      className={cn("size-4", isHighContrast ? "text-foreground" : "text-white/65")}
                      aria-hidden
                    />
                  </div>
                  <h3 className="mt-1 font-display text-lg font-bold tracking-tight sm:mt-1.5 sm:text-xl">
                    Invite viewers live
                  </h3>
                  <p
                    className={cn(
                      "mt-1 text-[13px] leading-snug sm:text-xs sm:leading-relaxed",
                      isHighContrast ? "text-muted-foreground" : "text-white/75",
                    )}
                  >
                    Anyone with this link can follow captions instantly—no sign-up needed.
                  </p>
                </div>

                {/* Invite Action Slot + Copy CTA */}
                <div
                  className={cn(
                    "relative z-10 mt-3.5 flex items-center justify-between gap-2 rounded-2xl p-1.5 pl-3.5 sm:mt-4",
                    isHighContrast
                      ? "border border-border bg-background"
                      : "border border-white/15 bg-black/30 backdrop-blur-md",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Link2
                      className={cn(
                        "size-4 shrink-0",
                        isHighContrast ? "text-foreground" : "text-white/75",
                      )}
                      aria-hidden
                    />
                    <span
                      className={cn(
                        "truncate text-[13px] font-medium",
                        isHighContrast ? "text-foreground" : "text-white/90",
                      )}
                    >
                      Instant viewer link
                    </span>
                  </div>
                  <button
                    id="share-meeting-btn"
                    type="button"
                    onClick={handleCopy}
                    aria-label="Copy shareable room link"
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold transition-all duration-150 active:scale-[0.97]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/60",
                      copied
                        ? "bg-emerald-500 text-white"
                        : isHighContrast
                          ? "bg-primary text-primary-foreground"
                          : "bg-white text-[oklch(0.16_0.032_264)] hover:bg-white/90",
                    )}
                  >
                    {copied ? (
                      <>
                        <Check className="size-4 shrink-0" aria-hidden />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-4 shrink-0" aria-hidden />
                        <span>Copy link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-between rounded-2xl border border-border/80 bg-card/90 p-5 text-center shadow-panel backdrop-blur-xl sm:rounded-3xl sm:p-6 md:text-left">
                <div>
                  <span className="font-mono text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
                    Viewer Mode
                  </span>
                  <h3 className="mt-1.5 font-display text-lg font-bold tracking-tight text-foreground sm:text-xl">
                    Customize your view
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground sm:text-sm">
                    Use <strong className="text-foreground">A- / A+</strong>, theme switch, or{" "}
                    <strong className="text-foreground">Present</strong> mode at the top anytime.
                  </p>
                </div>
              </div>
            )}

            {/* 3-Tile Centered Bento Spec Grid */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="flex flex-col items-center rounded-2xl border border-border/80 bg-card/90 px-2.5 py-2.5 text-center shadow-xs backdrop-blur-xl sm:p-3.5 md:items-start md:text-left">
                <Zap className="mb-1 size-4 text-signal sm:mb-1.5" aria-hidden />
                <p className="font-display text-[13px] font-bold text-foreground sm:text-sm">
                  16 ms
                </p>
                <p className="text-[11px] text-muted-foreground sm:text-xs">Audio stream</p>
              </div>
              <div className="flex flex-col items-center rounded-2xl border border-border/80 bg-card/90 px-2.5 py-2.5 text-center shadow-xs backdrop-blur-xl sm:p-3.5 md:items-start md:text-left">
                <ShieldCheck className="mb-1 size-4 text-emerald-500 sm:mb-1.5" aria-hidden />
                <p className="font-display text-[13px] font-bold text-foreground sm:text-sm">
                  Resilient
                </p>
                <p className="text-[11px] text-muted-foreground sm:text-xs">Auto-reconnect</p>
              </div>
              <div className="flex flex-col items-center rounded-2xl border border-border/80 bg-card/90 px-2.5 py-2.5 text-center shadow-xs backdrop-blur-xl sm:p-3.5 md:items-start md:text-left">
                <Monitor className="mb-1 size-4 text-live sm:mb-1.5" aria-hidden />
                <p className="font-display text-[13px] font-bold text-foreground sm:text-sm">
                  Stage
                </p>
                <p className="text-[11px] text-muted-foreground sm:text-xs">Full captions</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
