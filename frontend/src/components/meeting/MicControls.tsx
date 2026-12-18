import { memo, useState, useCallback } from "react";
import { Mic, MicOff, Square, Check, RotateCcw, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/Loading";
import { SPEECH_LANGUAGES, useDisplayStore, type SpeechLanguage } from "@/store/displayStore";

interface MicControlsProps {
  isHost: boolean;
  isCapturing: boolean;
  status: string;
  level: number;
  micError: string | null;
  connection: string;
  onStart: () => void;
  onStop: () => void;
  onClear: () => void;
  onWarm?: () => void;
}

/**
 * Bottom control bar with mic start / stop button and level meter.
 * Only the host can start/stop; guests see a read-only listener indicator.
 */
export const MicControls = memo(function MicControls({
  isHost,
  isCapturing,
  status,
  level,
  micError,
  connection,
  onStart,
  onStop,
  onClear,
  onWarm,
}: MicControlsProps) {
  const isReconnecting = connection === "reconnecting";
  const isConnecting =
    !isCapturing && (connection === "connecting" || connection === "idle" || isReconnecting);
  const canInteract = !isConnecting && status !== "ended";

  const [justCleared, setJustCleared] = useState(false);
  const language = useDisplayStore((s) => s.language);
  const setLanguage = useDisplayStore((s) => s.setLanguage);

  const handleLanguageChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const next = e.target.value as SpeechLanguage;
      setLanguage(next);
      if (!isCapturing) {
        onWarm?.();
      }
    },
    [isCapturing, onWarm, setLanguage],
  );

  const handleClear = useCallback(() => {
    onClear();
    setJustCleared(true);
    setTimeout(() => setJustCleared(false), 1500);
  }, [onClear]);

  // Level bar segments (8 bars)
  const segments = 8;
  const filledBars = Math.round(level * segments);

  if (!isHost) {
    return (
      <footer className="flex shrink-0 items-center justify-center px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:pb-4">
        <span className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/90 px-4 py-1.5 text-xs font-medium text-muted-foreground shadow-panel backdrop-blur-xl">
          <Mic className="size-3.5 text-signal" aria-hidden />
          Listening as participant
        </span>
      </footer>
    );
  }

  return (
    <footer
      className="pointer-events-none relative z-20 flex shrink-0 flex-col items-center px-0 pt-1 sm:px-6 sm:pb-4"
      aria-label="Microphone controls"
    >
      {micError && (
        <p
          role="alert"
          className="pointer-events-auto mb-2 rounded-xl border border-destructive/25 bg-destructive/10 px-3.5 py-1.5 text-center text-xs font-medium text-destructive backdrop-blur-md"
        >
          {micError}
        </p>
      )}

      <div className="pointer-events-auto flex w-full flex-col-reverse items-center justify-between gap-2.5 rounded-t-2xl border-t border-border/80 bg-card/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_36px_-16px_rgba(0,0,0,0.14)] ring-1 ring-inset ring-white/25 backdrop-blur-2xl sm:max-w-3xl sm:flex-row sm:gap-4 sm:rounded-2xl sm:border sm:px-5 sm:py-3 sm:shadow-lift dark:ring-white/10">
        {/* Dynamic Studio Voice Visualizer */}
        <div
          className="hidden h-8 items-center gap-1 sm:flex"
          aria-label={`Microphone level: ${Math.round(level * 100)}%`}
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(level * 100)}
        >
          {Array.from({ length: 7 }).map((_, i) => {
            const multipliers = [0.35, 0.6, 0.85, 1, 0.85, 0.6, 0.35];
            const multiplier = multipliers[i] ?? 1;
            const isActive = isCapturing && level > 0.01;
            const normalizedLevel = isActive ? Math.max(0.2, level * 1.85) : 0;

            const height = isActive
              ? Math.max(18, Math.min(100, normalizedLevel * multiplier * 100))
              : 18;

            return (
              <span
                key={i}
                style={{ height: `${height}%` }}
                className={cn(
                  "w-1.5 rounded-full transition-[height] duration-75 ease-out",
                  isActive ? "bg-gradient-to-t from-signal to-signal/70" : "bg-border/80",
                )}
              />
            );
          })}
        </div>

        {/* Main action buttons */}
        <div className="flex w-full items-center gap-2.5 sm:w-auto">
          <button
            id="mic-toggle-btn"
            onClick={isCapturing ? onStop : onStart}
            onMouseEnter={!isCapturing && canInteract ? onWarm : undefined}
            onPointerDown={!isCapturing && canInteract ? onWarm : undefined}
            onFocus={!isCapturing && canInteract ? onWarm : undefined}
            disabled={!canInteract}
            aria-label={isCapturing ? "Stop recording" : "Start conversation"}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all duration-150 sm:min-w-[136px] sm:flex-none",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
              "disabled:pointer-events-none disabled:opacity-50",
              isCapturing
                ? "border border-live/35 bg-live/15 text-live shadow-xs shadow-live/10 hover:bg-live/25"
                : "bg-gradient-to-b from-signal to-signal/90 text-signal-foreground shadow-md shadow-signal/25 ring-1 ring-white/15 hover:brightness-110",
              "active:scale-[0.97]",
            )}
          >
            {isConnecting ? (
              <Spinner className="size-4" />
            ) : isCapturing ? (
              <Square className="size-4 fill-current" aria-hidden />
            ) : (
              <Mic className="size-4" aria-hidden />
            )}
            {isConnecting
              ? isReconnecting
                ? "Reconnecting…"
                : "Connecting…"
              : isCapturing
                ? "Stop"
                : status === "waiting"
                  ? "Start"
                  : "Resume"}
          </button>

          <button
            onClick={handleClear}
            disabled={justCleared}
            aria-label="Start new conversation"
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-xs transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border active:scale-[0.97] sm:flex-none",
              justCleared
                ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                : "border border-border/80 bg-secondary/90 text-secondary-foreground hover:bg-secondary",
            )}
          >
            {justCleared ? (
              <>
                <Check className="size-4 animate-in zoom-in duration-200" aria-hidden />
                Cleared
              </>
            ) : (
              <>
                <RotateCcw className="size-4" aria-hidden />
                New
              </>
            )}
          </button>
        </div>

        {/* Language selector + Recording state indicator */}
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
          <label className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/80 bg-background/90 px-2.5 text-xs font-medium text-foreground shadow-xs">
            <Globe className="size-3.5 shrink-0 text-signal" aria-hidden />
            <select
              aria-label="Speech recognition language"
              value={language}
              onChange={handleLanguageChange}
              disabled={isCapturing}
              title={
                isCapturing
                  ? "Pause recording to switch language"
                  : "Select spoken language / accent"
              }
              className="cursor-pointer bg-transparent pr-1 text-xs font-medium text-foreground outline-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              {SPEECH_LANGUAGES.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-card text-foreground">
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center justify-end gap-1.5 text-xs font-medium text-muted-foreground sm:min-w-[82px]">
            {isCapturing ? (
              <>
                <span className="animate-pulse-live inline-block size-2 rounded-full bg-live" />
                <span className="text-foreground/90">Recording</span>
              </>
            ) : (
              <>
                <MicOff className="size-3.5" aria-hidden />
                <span>Paused</span>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
});
