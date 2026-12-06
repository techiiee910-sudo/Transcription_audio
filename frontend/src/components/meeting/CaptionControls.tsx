import { memo, useCallback, useEffect, useState } from "react";
import { Contrast, Maximize2, Minimize2, Monitor, Moon, Sun, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  FONT_SIZE_LABELS,
  FONT_SIZE_ORDER,
  useDisplayStore,
  type CaptionTheme,
} from "@/store/displayStore";

const THEME_META: Record<CaptionTheme, { label: string; shortLabel: string }> = {
  light: { label: "Light theme", shortLabel: "Light" },
  dark: { label: "Dark theme", shortLabel: "Dark" },
  "high-contrast": { label: "High contrast theme", shortLabel: "Contrast" },
};

function ThemeIcon({ theme }: { theme: CaptionTheme }) {
  if (theme === "dark") return <Moon className="size-3.5 shrink-0" aria-hidden />;
  if (theme === "high-contrast") return <Contrast className="size-3.5 shrink-0" aria-hidden />;
  return <Sun className="size-3.5 shrink-0" aria-hidden />;
}

/**
 * Unified toolbar for caption font size, Light/Dark/High-Contrast theme,
 * and Presentation / Full-screen Caption Mode across mobile and desktop.
 */
export const CaptionControls = memo(function CaptionControls({
  showFullscreen = false,
  fullWidth = false,
  className,
}: {
  showFullscreen?: boolean;
  fullWidth?: boolean;
  className?: string;
}) {
  const fontSize = useDisplayStore((s) => s.fontSize);
  const theme = useDisplayStore((s) => s.theme);
  const presentationMode = useDisplayStore((s) => s.presentationMode);
  const increaseFontSize = useDisplayStore((s) => s.increaseFontSize);
  const decreaseFontSize = useDisplayStore((s) => s.decreaseFontSize);
  const cycleTheme = useDisplayStore((s) => s.cycleTheme);
  const togglePresentationMode = useDisplayStore((s) => s.togglePresentationMode);
  const setPresentationMode = useDisplayStore((s) => s.setPresentationMode);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);

  useEffect(() => {
    setCanFullscreen(Boolean(document.fullscreenEnabled));
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const toggleBrowserFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      /* ignore fullscreen permission errors */
    }
  }, []);

  const handleExitPresentation = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    setPresentationMode(false);
  }, [setPresentationMode]);

  const sizeIdx = FONT_SIZE_ORDER.indexOf(fontSize);
  const canDecrease = sizeIdx > 0;
  const canIncrease = sizeIdx < FONT_SIZE_ORDER.length - 1;
  const themeMeta = THEME_META[theme];

  return (
    <div
      className={cn("flex items-center gap-2", fullWidth && "w-full justify-between", className)}
      role="group"
      aria-label="Caption display controls"
    >
      {/* Font Size Stepper: A- | Label | A+ */}
      <div className="inline-flex h-8 items-center overflow-hidden rounded-xl border border-border/80 bg-background/90 shadow-xs">
        <button
          type="button"
          onClick={decreaseFontSize}
          disabled={!canDecrease}
          title={`Decrease caption size (Current: ${FONT_SIZE_LABELS[fontSize]})`}
          aria-label="Decrease caption font size"
          className={cn(
            "inline-flex h-full min-w-[32px] items-center justify-center px-2 text-xs font-semibold text-foreground transition-colors",
            "hover:bg-accent hover:text-accent-foreground active:bg-accent/80 disabled:pointer-events-none disabled:opacity-35",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-signal/50",
          )}
        >
          A-
        </button>
        <span
          className="inline-flex h-full min-w-[56px] items-center justify-center border-x border-border/60 bg-muted/40 px-2 font-mono text-[11px] font-medium text-muted-foreground select-none"
          aria-live="polite"
        >
          {FONT_SIZE_LABELS[fontSize]}
        </span>
        <button
          type="button"
          onClick={increaseFontSize}
          disabled={!canIncrease}
          title={`Increase caption size (Current: ${FONT_SIZE_LABELS[fontSize]})`}
          aria-label="Increase caption font size"
          className={cn(
            "inline-flex h-full min-w-[32px] items-center justify-center px-2 text-xs font-semibold text-foreground transition-colors",
            "hover:bg-accent hover:text-accent-foreground active:bg-accent/80 disabled:pointer-events-none disabled:opacity-35",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-signal/50",
          )}
        >
          A+
        </button>
      </div>

      {/* Right group: Theme + Fullscreen + Present/Exit */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={cycleTheme}
          title={`${themeMeta.label} (click to switch)`}
          aria-label={`Switch display theme (current: ${themeMeta.label})`}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/80 bg-background/90 px-2.5 text-xs font-medium text-foreground shadow-xs transition-colors",
            "hover:border-signal/50 hover:bg-accent hover:text-accent-foreground active:scale-[0.98]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
          )}
        >
          <ThemeIcon theme={theme} />
          <span>{themeMeta.shortLabel}</span>
        </button>

        {showFullscreen && canFullscreen && (
          <button
            type="button"
            onClick={toggleBrowserFullscreen}
            title={isFullscreen ? "Exit browser fullscreen" : "Enter browser fullscreen"}
            aria-label={isFullscreen ? "Exit browser fullscreen" : "Enter browser fullscreen"}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/80 bg-background/90 px-2.5 text-xs font-medium text-foreground shadow-xs transition-colors",
              "hover:border-signal/50 hover:bg-accent hover:text-accent-foreground active:scale-[0.98]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
            )}
          >
            {isFullscreen ? (
              <Minimize2 className="size-3.5 shrink-0" aria-hidden />
            ) : (
              <Maximize2 className="size-3.5 shrink-0" aria-hidden />
            )}
            <span className="hidden sm:inline">{isFullscreen ? "Window" : "Fullscreen"}</span>
          </button>
        )}

        {presentationMode ? (
          <button
            type="button"
            onClick={handleExitPresentation}
            title="Exit Caption / Presentation Mode (Esc)"
            aria-label="Exit presentation mode"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/80 bg-background/90 px-2.5 text-xs font-semibold text-foreground shadow-xs transition-colors",
              "hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive active:scale-[0.98]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
            )}
          >
            <X className="size-3.5 shrink-0" aria-hidden />
            <span>Exit</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={togglePresentationMode}
            title="Enter full-screen Caption / Presentation Mode"
            aria-label="Enter caption presentation mode"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/80 bg-background/90 px-2.5 text-xs font-medium text-foreground shadow-xs transition-colors",
              "hover:border-signal/50 hover:bg-accent hover:text-accent-foreground active:scale-[0.98]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
            )}
          >
            <Monitor className="size-3.5 shrink-0 text-signal" aria-hidden />
            <span>Present</span>
          </button>
        )}
      </div>
    </div>
  );
});
