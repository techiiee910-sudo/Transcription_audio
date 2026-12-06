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
 * Asymmetric bento broadcast stage shown before the host begins streaming.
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
    <div className="relative flex flex-1 flex-col justify-center overflow-y-auto px-4 py-5 sm:px-8 sm:py-8">
      <div className="mx-auto w-full max-w-4xl">
        {/* Main Asymmetric Bento Layout */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-stretch md:gap-5">
          {/* Left / Top Editorial Hero Tile */}
          <div className="flex flex-col justify-between rounded-3xl border border-border/80 bg-card/85 p-5 shadow-panel ring-1 ring-inset ring-white/40 backdrop-blur-xl sm:p-7 md:col-span-7 dark:ring-white/10">
            <div>
              {/* Hardware-style acoustic status strip */}
              <div className="mb-5 flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
                  <span>Studio Online</span>
                </div>

                {/* Breathing acoustic mini-waveform */}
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

              {/* Bold Left-Aligned Editorial Headline */}
              <h2 className="font-display text-[28px] leading-[1.08] font-bold tracking-tight text-foreground sm:text-[38px]">
                {isHost ? (
                  <>
                    Speak live.
                    <br />
                    <span className="text-signal">Stream every word.</span>
                  </>
                ) : (
                  <>
                    Live room
                    <br />
                    <span className="text-signal">standing by.</span>
                  </>
                )}
              </h2>

              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                {isHost
                  ? "Hit Start below when you're ready. Your voice turns into live captions across every connected screen in milliseconds."
                  : "You're connected to the room. Captions will stream onto your screen automatically the moment the host speaks."}
              </p>
            </div>

            {/* Bottom Prompt Bar */}
            <div className="mt-6 flex items-center gap-2.5 border-t border-border/60 pt-4 text-xs text-muted-foreground">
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

          {/* Right Column: Contrast Broadcast Pass + 3-Tile Bento Specs */}
          <div className="flex flex-col gap-4 md:col-span-5">
            {/* High-Contrast Dark Obsidian Broadcast Pass Card */}
            {isHost ? (
              <div
                className={cn(
                  "relative flex flex-1 flex-col justify-between overflow-hidden rounded-3xl p-5 shadow-lift sm:p-6",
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
                        "font-mono text-[10px] font-semibold tracking-widest uppercase",
                        isHighContrast ? "text-foreground/80" : "text-white/60",
                      )}
                    >
                      Broadcast Pass
                    </span>
                    <ArrowUpRight
                      className={cn("size-4", isHighContrast ? "text-foreground" : "text-white/60")}
                      aria-hidden
                    />
                  </div>
                  <h3 className="mt-1.5 font-display text-lg font-bold tracking-tight">
                    Invite viewers live
                  </h3>
                  <p
                    className={cn(
                      "mt-1 text-xs leading-relaxed",
                      isHighContrast ? "text-muted-foreground" : "text-white/70",
                    )}
                  >
                    Share this link—anyone can follow captions instantly without signing up.
                  </p>
                </div>

                {/* Clean Invite Action Slot + Copy CTA */}
                <div
                  className={cn(
                    "relative z-10 mt-4 flex items-center justify-between gap-2 rounded-2xl p-1.5 pl-3",
                    isHighContrast
                      ? "border border-border bg-background"
                      : "border border-white/15 bg-black/30 backdrop-blur-md",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Link2
                      className={cn(
                        "size-3.5 shrink-0",
                        isHighContrast ? "text-foreground" : "text-white/70",
                      )}
                      aria-hidden
                    />
                    <span
                      className={cn(
                        "truncate text-xs font-medium",
                        isHighContrast ? "text-foreground" : "text-white/85",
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
                      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-all duration-150 active:scale-[0.97]",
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
                        <Check className="size-3.5 shrink-0" aria-hidden />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5 shrink-0" aria-hidden />
                        <span>Copy link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-between rounded-3xl border border-border/80 bg-card/85 p-5 shadow-panel backdrop-blur-xl sm:p-6">
                <div>
                  <span className="font-mono text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
                    Viewer Mode
                  </span>
                  <h3 className="mt-1.5 font-display text-lg font-bold tracking-tight text-foreground">
                    Customize your view
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Adjust caption size (<strong className="text-foreground">A- / A+</strong>),
                    switch themes, or open <strong className="text-foreground">Present</strong> mode
                    anytime.
                  </p>
                </div>
              </div>
            )}

            {/* 3-Tile Mini Bento Spec Grid */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-border/80 bg-card/85 p-3 shadow-xs backdrop-blur-xl">
                <Zap className="mb-1.5 size-4 text-signal" aria-hidden />
                <p className="font-display text-xs font-bold text-foreground">16 ms</p>
                <p className="text-[10px] text-muted-foreground">Audio stream</p>
              </div>
              <div className="rounded-2xl border border-border/80 bg-card/85 p-3 shadow-xs backdrop-blur-xl">
                <ShieldCheck className="mb-1.5 size-4 text-emerald-500" aria-hidden />
                <p className="font-display text-xs font-bold text-foreground">Resilient</p>
                <p className="text-[10px] text-muted-foreground">Auto-reconnect</p>
              </div>
              <div className="rounded-2xl border border-border/80 bg-card/85 p-3 shadow-xs backdrop-blur-xl">
                <Monitor className="mb-1.5 size-4 text-live" aria-hidden />
                <p className="font-display text-xs font-bold text-foreground">Stage</p>
                <p className="text-[10px] text-muted-foreground">Full captions</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
