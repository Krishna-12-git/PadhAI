export type SpeechLocale = "en-IN" | "hi-IN";

type SpeechResults = ArrayLike<{ readonly isFinal: boolean; readonly 0?: { readonly transcript: string } }>;

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: { results: SpeechResults }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechConstructor = new () => BrowserSpeechRecognition;
type SpeechWindow = {
  isSecureContext: boolean;
  SpeechRecognition?: SpeechConstructor;
  webkitSpeechRecognition?: SpeechConstructor;
};

export function speechConstructor(scope: SpeechWindow | undefined =
  typeof window === "undefined" ? undefined : window as unknown as SpeechWindow) {
  if (!scope?.isSecureContext) return undefined;
  if (typeof scope.SpeechRecognition === "function") return scope.SpeechRecognition;
  if (typeof scope.webkitSpeechRecognition === "function") return scope.webkitSpeechRecognition;
}

export const MAX_DICTATION_CHARS = 4_000;
export const SPEECH_DURATION_MS = 30_000;
export const SPEECH_STOP_GRACE_MS = 2_000;

export function truncateSpeech(text: string, limit: number) {
  return text.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "");
}

export function appendDictation(draft: string, transcript: string, limit: number) {
  const separator = draft && !/\s$/.test(draft) ? " " : "";
  const available = limit - draft.length - separator.length;
  if (available <= 0) return draft;
  const addition = truncateSpeech(transcript, available).trimEnd();
  return addition ? draft + separator + addition : draft;
}

export function speechError(error: string) {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone or speech service access was blocked. Check browser permissions, then try again or keep typing.";
    case "audio-capture":
      return "No microphone is available. Check the device and browser settings, or keep typing.";
    case "no-speech":
      return "I didn’t catch any speech. Try again or keep typing.";
    case "network":
      return "The browser’s speech service couldn’t connect. Check your connection or keep typing.";
    case "language-not-supported":
      return "This speech language is unavailable in your browser. Try the other language or keep typing.";
    default:
      return "Speech input was interrupted. Try again or keep typing.";
  }
}
