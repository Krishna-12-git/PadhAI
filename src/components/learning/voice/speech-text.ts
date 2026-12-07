import type { ConversationEntry } from "../TutorMessage";
import { truncateSpeech } from "@/lib/frontend/speech-recognition";

export const MAX_PLAYBACK_CHARS = 2_800;

export function tutorSpeech(entry: Exclude<ConversationEntry, { mode: "learner" }>) {
  const parts = entry.mode === "discussion" ? [entry.feedback, entry.hint]
    : [entry.approach, ...entry.explanation, entry.dry_run, entry.time_complexity, entry.space_complexity, ...entry.edge_cases];
  const source = parts.filter(Boolean).join("\n").slice(0, 24_000);
  const hindi = /\p{Script=Devanagari}/u.test(source);
  const codeNotice = hindi ? "कोड संदेश में उपलब्ध है।" : "Code is available in the message.";
  const diagramNotice = hindi ? "चित्र या उदाहरण संदेश में उपलब्ध है।" : "A visual or walkthrough is available in the message.";
  const hasCode = entry.mode === "solution" || Boolean(entry.snippet) || /^\s*(?:```|~~~)/mu.test(source);
  const body = source
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:^ {0,3}\1[ \t]*$|(?![\s\S]))|$)/gm, " ")
    .replace(/!?\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/gu, "$1")
    .replace(/https?:\/\/[^\s<>]+/giu, hindi ? " लिंक " : " link ")
    .replace(/^\s*(?:#{1,6}\s+|[-*>]\s+|\d+[.)]\s+)/gmu, "")
    .replace(/[`*]/gu, "")
    .replace(/≤|≥|≠/gu, (operator) => (hindi
      ? { "≤": " से कम या बराबर ", "≥": " से अधिक या बराबर ", "≠": " बराबर नहीं " }
      : { "≤": " less than or equal to ", "≥": " greater than or equal to ", "≠": " not equal to " })[operator]!)
    .replace(/\s*\n+\s*/gu, ". ").replace(/\s+/gu, " ").trim();
  const notice = [hasCode && codeNotice, (entry.visualization || entry.walkthrough) && diagramNotice].filter(Boolean).join(" ");
  const text = [truncateSpeech(body, MAX_PLAYBACK_CHARS - notice.length - 1), notice].filter(Boolean).join(" ");
  return { text, lang: hindi ? "hi-IN" : "en-IN" };
}
