import { useEffect } from "react";
import { Mic, Square } from "lucide-react";
import { MeetingHeader } from "./MeetingHeader";
import { MeetingStatus as MeetingStatusBadge } from "./MeetingStatus";
import { CaptionControls } from "./CaptionControls";
import { MicControls } from "./MicControls";
import { WaitingScreen } from "./WaitingScreen";
import { Transcript } from "@/components/transcript/Transcript";
import { ParticipantList } from "@/components/participants/ParticipantList";
import { Loading } from "@/components/ui/Loading";
import { useMeeting } from "@/hooks/useMeeting";
import { useDisplayStore } from "@/store/displayStore";
import { cn } from "@/lib/utils";

interface MeetingRoomProps {
  meetingId: string;
}

/**
 * Top-level meeting layout. Consumes useMeeting and distributes
 * all state to dumb child components. No business logic here.
 */
export function MeetingRoom({ meetingId }: MeetingRoomProps) {
  const {
    meeting,
    status,
    connection,
    participants,
    loading,
    notFound,
    isHost,
    isCapturing,
    level,
    micError,
    startConversation,
    stopConversation,
    clearConversation,
    warmStream,
  } = useMeeting(meetingId);

  const theme = useDisplayStore((s) => s.theme);
  const presentationMode = useDisplayStore((s) => s.presentationMode);
  const hydrate = useDisplayStore((s) => s.hydrate);
  const setPresentationMode = useDisplayStore((s) => s.setPresentationMode);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!presentationMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined);
        }
        setPresentationMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [presentationMode, setPresentationMode]);

  const themeClass =
    theme === "dark" ? "dark" : theme === "high-contrast" ? "dark high-contrast" : "";

  if (loading) {
    return (
      <div className={cn("flex h-screen flex-col bg-background text-foreground", themeClass)}>
        <Loading label="Loading conversation…" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div
        className={cn(
          "flex h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground",
          themeClass,
        )}
      >
        <p className="text-2xl font-semibold text-foreground">Conversation not found</p>
        <p className="text-sm text-muted-foreground">
          This link may be invalid or the conversation may have ended.
        </p>
        <a
          href="/"
          className="mt-2 inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Back to home
        </a>
      </div>
    );
  }

  const showTranscript = status === "live" || status === "ended";
  const canToggleMic =
    status !== "ended" &&
    (isCapturing ||
      (connection !== "connecting" && connection !== "idle" && connection !== "reconnecting"));

  return (
    <div
      className={cn(
        "relative flex h-screen flex-col overflow-hidden bg-background text-foreground selection:bg-live/30",
        themeClass,
      )}
    >
      {/* Subtle ambient glows (hidden in high-contrast mode for pure black/white clarity) */}
      {theme !== "high-contrast" && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-[10%] -top-[20%] h-[50%] w-[50%] rounded-full bg-signal/10 blur-[120px]" />
          <div className="absolute -right-[10%] bottom-[0%] h-[40%] w-[40%] rounded-full bg-live/10 blur-[100px]" />
        </div>
      )}

      <div className="relative z-10 flex h-full flex-col">
        {/* Header (compact floating bar in Presentation Mode) */}
        {presentationMode ? (
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-card/90 px-4 py-2.5 backdrop-blur-md md:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <MeetingStatusBadge status={status} />
              <span className="hidden truncate font-display text-sm font-semibold text-foreground sm:block">
                {meeting?.name ?? "Live Captions"}
              </span>
              {isHost && (
                <button
                  type="button"
                  onClick={isCapturing ? stopConversation : startConversation}
                  onMouseEnter={!isCapturing && canToggleMic ? warmStream : undefined}
                  onPointerDown={!isCapturing && canToggleMic ? warmStream : undefined}
                  onFocus={!isCapturing && canToggleMic ? warmStream : undefined}
                  disabled={!canToggleMic}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/50 disabled:pointer-events-none disabled:opacity-50",
                    isCapturing
                      ? "border border-live/40 bg-live/15 text-live hover:bg-live/25"
                      : "bg-signal text-signal-foreground hover:bg-signal/90",
                  )}
                >
                  {isCapturing ? (
                    <>
                      <Square className="size-3 fill-current" aria-hidden />
                      Stop
                    </>
                  ) : (
                    <>
                      <Mic className="size-3.5" aria-hidden />
                      {status === "waiting" ? "Start" : "Resume"}
                    </>
                  )}
                </button>
              )}
            </div>
            <CaptionControls showFullscreen />
          </header>
        ) : (
          <MeetingHeader
            meeting={meeting}
            status={status}
            isHost={isHost}
            level={level}
            isCapturing={isCapturing}
          />
        )}

        {(connection === "reconnecting" || connection === "error") && (
          <div
            role="status"
            aria-live="polite"
            className="flex shrink-0 items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200"
          >
            <span
              className="inline-block size-2 animate-pulse rounded-full bg-amber-500"
              aria-hidden
            />
            {connection === "reconnecting"
              ? isCapturing
                ? "Connection lost — reconnecting… Buffering your audio locally."
                : "Connection lost — reconnecting…"
              : "Unable to reach server — check your connection."}
          </div>
        )}

        {/* Body */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Sidebar — hidden on mobile and in Presentation Mode */}
          {!presentationMode && (
            <aside className="hidden w-56 shrink-0 flex-col border-r border-border/50 bg-card/40 backdrop-blur-md lg:flex xl:w-64">
              <ParticipantList participants={participants} />
            </aside>
          )}

          {/* Main content area */}
          <main className="relative z-0 flex min-w-0 flex-1 flex-col">
            {showTranscript ? (
              <Transcript />
            ) : (
              <WaitingScreen meetingId={meetingId} isHost={isHost} />
            )}
          </main>
        </div>

        {/* Footer controls — hidden in Presentation Mode */}
        {!presentationMode && (
          <MicControls
            isHost={isHost}
            isCapturing={isCapturing}
            status={status}
            level={level}
            micError={micError}
            connection={connection}
            onStart={startConversation}
            onStop={stopConversation}
            onClear={clearConversation}
            onWarm={warmStream}
          />
        )}
      </div>
    </div>
  );
}
