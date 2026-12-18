import { create } from "zustand";

export type CaptionFontSize = "md" | "lg" | "xl" | "2xl";
export type CaptionTheme = "light" | "dark" | "high-contrast";
export type SpeechLanguage = "en" | "en-IN" | "en-US" | "en-GB" | "multi";

export const SPEECH_LANGUAGES: Array<{ value: SpeechLanguage; label: string }> = [
  { value: "en", label: "English" },
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (US)" },
  { value: "en-GB", label: "English (UK)" },
  { value: "multi", label: "Auto / Multi" },
];

export const FONT_SIZE_ORDER: CaptionFontSize[] = ["md", "lg", "xl", "2xl"];

export const FONT_SIZE_LABELS: Record<CaptionFontSize, string> = {
  md: "Normal",
  lg: "Large",
  xl: "XL",
  "2xl": "Stage",
};

export const CAPTION_TEXT_CLASSES: Record<CaptionFontSize, string> = {
  md: "text-[16px] leading-[1.65] md:text-[17px] md:leading-[1.7]",
  lg: "text-[20px] leading-[1.55] md:text-[23px] md:leading-[1.55]",
  xl: "text-[26px] leading-[1.45] md:text-[32px] md:leading-[1.45]",
  "2xl": "text-[34px] leading-[1.35] md:text-[44px] md:leading-[1.35]",
};

export const CAPTION_CARET_CLASSES: Record<CaptionFontSize, string> = {
  md: "h-[18px] w-[2px] translate-y-[3px]",
  lg: "h-[24px] w-[2.5px] translate-y-[3px]",
  xl: "h-[32px] w-[3px] translate-y-[4px]",
  "2xl": "h-[42px] w-[3.5px] translate-y-[5px]",
};

const STORAGE_KEY = "stt:display";

interface PersistedDisplay {
  fontSize: CaptionFontSize;
  theme: CaptionTheme;
  language: SpeechLanguage;
}

const VALID_LANGUAGES: SpeechLanguage[] = ["en", "en-IN", "en-US", "en-GB", "multi"];

function loadPreferences(): PersistedDisplay {
  if (typeof window === "undefined") {
    return { fontSize: "md", theme: "light", language: "en" };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { fontSize: "md", theme: "light", language: "en" };
    const parsed = JSON.parse(raw) as Partial<PersistedDisplay>;
    const fontSize = FONT_SIZE_ORDER.includes(parsed.fontSize as CaptionFontSize)
      ? (parsed.fontSize as CaptionFontSize)
      : "md";
    const theme =
      parsed.theme === "light" || parsed.theme === "dark" || parsed.theme === "high-contrast"
        ? parsed.theme
        : "light";
    const language = VALID_LANGUAGES.includes(parsed.language as SpeechLanguage)
      ? (parsed.language as SpeechLanguage)
      : "en";
    return { fontSize, theme, language };
  } catch {
    return { fontSize: "md", theme: "light", language: "en" };
  }
}

function savePreferences(prefs: PersistedDisplay) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore storage quota errors */
  }
}

interface DisplayState {
  fontSize: CaptionFontSize;
  fontSizeBeforePresent: CaptionFontSize | null;
  theme: CaptionTheme;
  language: SpeechLanguage;
  presentationMode: boolean;
  hydrated: boolean;

  hydrate: () => void;
  setFontSize: (fontSize: CaptionFontSize) => void;
  increaseFontSize: () => void;
  decreaseFontSize: () => void;
  setTheme: (theme: CaptionTheme) => void;
  cycleTheme: () => void;
  setLanguage: (language: SpeechLanguage) => void;
  setPresentationMode: (enabled: boolean) => void;
  togglePresentationMode: () => void;
}

const THEME_ORDER: CaptionTheme[] = ["light", "dark", "high-contrast"];

export const useDisplayStore = create<DisplayState>((set, get) => ({
  fontSize: "md",
  fontSizeBeforePresent: null,
  theme: "light",
  language: "en",
  presentationMode: false,
  hydrated: false,

  hydrate: () => {
    if (get().hydrated) return;
    const prefs = loadPreferences();
    set({ ...prefs, hydrated: true });
  },

  setFontSize: (fontSize) => {
    // Only persist to normal preferences when not temporarily overriding in Presentation Mode
    if (!get().presentationMode) {
      savePreferences({ fontSize, theme: get().theme, language: get().language });
    }
    set({ fontSize });
  },

  increaseFontSize: () => {
    const idx = FONT_SIZE_ORDER.indexOf(get().fontSize);
    const next = FONT_SIZE_ORDER[Math.min(FONT_SIZE_ORDER.length - 1, idx + 1)]!;
    get().setFontSize(next);
  },

  decreaseFontSize: () => {
    const idx = FONT_SIZE_ORDER.indexOf(get().fontSize);
    const next = FONT_SIZE_ORDER[Math.max(0, idx - 1)]!;
    get().setFontSize(next);
  },

  setTheme: (theme) => {
    const normalFont = get().fontSizeBeforePresent ?? get().fontSize;
    savePreferences({ fontSize: normalFont, theme, language: get().language });
    set({ theme });
  },

  cycleTheme: () => {
    const idx = THEME_ORDER.indexOf(get().theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length]!;
    get().setTheme(next);
  },

  setLanguage: (language) => {
    const normalFont = get().fontSizeBeforePresent ?? get().fontSize;
    savePreferences({ fontSize: normalFont, theme: get().theme, language });
    set({ language });
  },

  setPresentationMode: (enabled) => {
    if (enabled === get().presentationMode) return;
    if (enabled) {
      const current = get().fontSize;
      set({
        presentationMode: true,
        fontSizeBeforePresent: current,
        fontSize: current === "md" ? "xl" : current,
      });
    } else {
      const restore = get().fontSizeBeforePresent;
      set({
        presentationMode: false,
        fontSizeBeforePresent: null,
        ...(restore ? { fontSize: restore } : {}),
      });
    }
  },

  togglePresentationMode: () => {
    get().setPresentationMode(!get().presentationMode);
  },
}));
