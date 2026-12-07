export type TutorLanguage = "English" | "Hindi" | "Hinglish";
export type TutorLanguagePreference = { language: TutorLanguage; script: "Latin" | "Devanagari" };

export function requestedLanguage(message?: string): TutorLanguagePreference | undefined {
  const prose = message?.replace(/^ *(`{3,}|~{3,}).*[\s\S]*?(?:^ *\1[ \t]*$|(?![\s\S]))/gm, "").replace(/`[^`\n]*`/gu, "");
  if (!prose) return;
  const matches = [...prose.matchAll(/\b(?:answer|explain|respond|reply|write|describe|show|use|tell|give|quiz me|ask|switch)\b[^.!?\n]{0,72}?\b(?:in|to) (Romanized Hindi|Roman Hindi|English|Hindi|Hinglish)\b|\b(Romanized Hindi|Roman Hindi|English|Hindi|Hinglish)\s+only\b/giu)].filter((match) => !/(?:don[’']t|do not|never)\s+(?:please\s+)?$/iu.test(prose.slice(Math.max(0, match.index - 24), match.index)));
  const name = (matches.at(-1)?.[1] ?? matches.at(-1)?.[2])?.toLowerCase();
  if (/देवनागरी\s+में|हिंदी\s+में|हिन्दी\s+में/u.test(prose) && !name) return { language: "Hindi", script: "Devanagari" };
  if (/^(?:please\s+)?(?:romanized|roman) hindi[.!]?$/iu.test(prose)) return { language: "Hindi", script: "Latin" };
  if (!name) return;
  if (name === "english") return { language: "English", script: "Latin" };
  if (name === "hinglish") return { language: "Hinglish", script: "Latin" };
  return { language: "Hindi", script: /\b(?:romanized|roman|latin)\b/iu.test(name + " " + prose) ? "Latin" : "Devanagari" };
}

export function languageInstruction(preference: TutorLanguagePreference) {
  const { language, script } = preference;
  const locale = language === "English" ? "en" : language === "Hindi" && script === "Devanagari" ? "hi" : "hinglish";
  return `Use ${language} in ${script} script for explanations, hints, practice prompts and feedback, diagram captions, and walkthrough steps. Set diagram locale to ${locale}. Preserve code, identifiers, literal output, and necessary technical terms.`;
}
