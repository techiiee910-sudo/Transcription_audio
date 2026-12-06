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
 * Shared controls for caption font size, Light/Dark/High-Contrast theme,
 * and Presentation / Full-screen Caption Mode.
 */
export const CaptionControls = memo(function CaptionControls({
  showFullscreen = false,
  className,
}: {
  showFullscreen?: boolean;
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

  useEffect(() => {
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
      className={cn("flex items-center gap-1.5", className)}
      role="group"
      aria-label="Caption display controls"
    >
      {/* Font Size A- / A+ */}
      <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
        <button
          type="button"
          onClick={decreaseFontSize}
          disabled={!canDecrease}
          title={`Decrease caption size (Current: ${FONT_SIZE_LABELS[fontSize]})`}
          aria-label="Decrease caption font size"
          className={cn(
            "inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-semibold text-foreground transition-colors",
            "hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
          )}
        >
          A-
        </button>
        <span
          className="hidden px-1.5 font-mono text-[11px] text-muted-foreground sm:inline"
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
            "inline-flex h-7 items-center justify-center rounded-md px-2 text-xs font-semibold text-foreground transition-colors",
            "hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-40",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
          )}
        >
          A+
        </button>
      </div>

      {/* Light / Dark / High-Contrast toggle */}
      <button
        type="button"
        onClick={cycleTheme}
        title={`${themeMeta.label} (click to switch)`}
        aria-label={`Switch display theme (current: ${themeMeta.label})`}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors",
          "hover:border-signal/50 hover:bg-accent hover:text-accent-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
        )}
      >
        <ThemeIcon theme={theme} />
        <span className="hidden md:inline">{themeMeta.shortLabel}</span>
      </button>

      {/* Browser Fullscreen button (shown inside presentation bar) */}
      {showFullscreen && (
        <button
          type="button"
          onClick={toggleBrowserFullscreen}
          title={isFullscreen ? "Exit browser fullscreen" : "Enter browser fullscreen"}
          aria-label={isFullscreen ? "Exit browser fullscreen" : "Enter browser fullscreen"}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors",
            "hover:border-signal/50 hover:bg-accent hover:text-accent-foreground",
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

      {/* Presentation / Caption Mode toggle */}
      {presentationMode ? (
        <button
          type="button"
          onClick={handleExitPresentation}
          title="Exit Caption / Presentation Mode (Esc)"
          aria-label="Exit presentation mode"
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground transition-colors",
            "hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive",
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
            "inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors",
            "hover:border-signal/50 hover:bg-accent hover:text-accent-foreground",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50",
          )}
        >
          <Monitor className="size-3.5 shrink-0" aria-hidden />
          <span className="hidden lg:inline">Present</span>
        </button>
      )}
    </div>
  );
});
