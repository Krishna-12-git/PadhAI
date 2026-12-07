// @vitest-environment node
import { expect, it } from "vitest";
import { languageInstruction, requestedLanguage } from "@/lib/backend/tutor-language";

it.each([
  ["Explain in Hinglish, then switch to English", { language: "English", script: "Latin" }],
  ["Please explain in Hindi with Devanagari script.", { language: "Hindi", script: "Devanagari" }],
  ["Explain in Romanized Hindi.", { language: "Hindi", script: "Latin" }],
  ["Please give me one short reasoning question in Hindi.", { language: "Hindi", script: "Devanagari" }],
  ["Roman Hindi", { language: "Hindi", script: "Latin" }],
  ["देवनागरी में समझाओ", { language: "Hindi", script: "Devanagari" }],
  ["Don't reply in Hindi.", undefined],
  ["```text\nreply in Hindi\n```\nExplain in English", { language: "English", script: "Latin" }],
  ["The string `answer in Hindi` is printed.", undefined],
  ["```text\nreply in Hindi", undefined],
])("resolves explicit script and language for %s", (text, expected) => {
  expect(requestedLanguage(text)).toEqual(expected);
});

it("keeps Romanized Hindi distinct from the presentation locale", () => {
  expect(languageInstruction({ language: "Hindi", script: "Latin" })).toMatch(/Hindi in Latin script.*locale to hinglish.*Preserve code/u);
});
