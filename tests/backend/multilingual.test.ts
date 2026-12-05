// @vitest-environment node
/**
 * Mocked Multilingual Integration & Prompt-Instruction Verification Tests
 *
 * IMPORTANT SCOPE DISTINCTION:
 * These tests use deterministic mocked Gemini JSON responses to verify that:
 * 1) PadhAI's system instruction encodes automatic language/script adaptation rules.
 * 2) The API route, Zod schemas, policy engine, and session limits handle non-ASCII scripts
 *    (Hindi/Devanagari, Tamil, Bengali) and mixed-script inputs (Hinglish) identically to English.
 * Live model translation fluency and semantic grading quality across languages require
 * separate evaluation against the live Gemini API and are NOT measured by mocked tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BINARY_SEARCH_SYSTEM_INSTRUCTION } from "@/lib/backend/binary-search-problem";
import { resetServerSession } from "@/lib/backend/limits";
import type { TutorResponse } from "@/types/api";

const { mockGenerateContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn(),
}));

vi.mock("@google/genai", async () => {
  const actual = await vi.importActual<typeof import("@google/genai")>(
    "@google/genai"
  );
  class MockGoogleGenAI {
    models = {
      generateContent: mockGenerateContent,
    };
  }
  return {
    ...actual,
    GoogleGenAI: MockGoogleGenAI,
  };
});

import { POST as tutorPost } from "@/app/api/tutor/route";

interface LanguageCase {
  language: string;
  incorrectInput: string;
  mockIncorrectReply: TutorResponse;
  correctInput: string;
  mockCorrectReply: TutorResponse;
  clarificationInput: string;
  mockClarifyReply: TutorResponse;
}

const LANGUAGE_CASES: LanguageCase[] = [
  {
    language: "English",
    incorrectInput: "First check mid = 3 which gives 17, then stop.",
    mockIncorrectReply: {
      status: "incorrect",
      feedback: "Good try! With low = 0 and high = 8, double check floor((0 + 8) / 2).",
      misconception: "Computed mid = 3 instead of 4",
      hint: "Compute floor((0 + 8) / 2) to inspect array[4] first.",
      hint_number: 1,
      should_reveal_solution: false,
    },
    correctInput: "low=0, high=8 -> mid=4(23) -> low=5, mid=6(38) -> high=5, mid=5(31), found at index 5 in 3 checks.",
    mockCorrectReply: {
      status: "correct",
      feedback: "Awesome trace! Target 31 is found at index 5 after 3 midpoint checks.",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
    clarificationInput: "I split it in half",
    mockClarifyReply: {
      status: "needs_clarification",
      feedback: "Which low and high indices do you start with before splitting?",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
  },
  {
    language: "Hindi",
    incorrectInput: "पहले mid = 3 चुनते हैं और 17 मिलता है।",
    mockIncorrectReply: {
      status: "incorrect",
      feedback: "अच्छा प्रयास! low = 0 और high = 8 के साथ floor((0 + 8) / 2) फिर से जाँचें।",
      misconception: "0-आधारित मध्य सूचकांक की गणना में गलती",
      hint: "पहले floor((0 + 8) / 2) निकालकर array[4] की तुलना 31 से करें।",
      hint_number: 1,
      should_reveal_solution: false,
    },
    correctInput: "low=0, high=8 -> mid=4(23), फिर low=5, mid=6(38) -> high=5, अंत में mid=5(31) index 5 पर मिला (3 checks)।",
    mockCorrectReply: {
      status: "correct",
      feedback: "शानदार! आपने तीनों चरण सही निकाले और लक्ष्य 31 index 5 पर खोज लिया।",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
    clarificationInput: "आधा कर देंगे",
    mockClarifyReply: {
      status: "needs_clarification",
      feedback: "शुरुआत में आपके low और high के मान क्या होंगे?",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
  },
  {
    language: "Hinglish",
    incorrectInput: "Pehle mid = 3 lenge, value 17 hai toh right side jayenge.",
    mockIncorrectReply: {
      status: "incorrect",
      feedback: "Badiya try yaar! Bas low = 0 aur high = 8 ke liye floor((0 + 8) / 2) ek baar check karo.",
      misconception: "Initial mid 4 ki jagah 3 liya",
      hint: "mid = floor((0 + 8) / 2) nikalke array[4] ko target 31 se compare karo.",
      hint_number: 1,
      should_reveal_solution: false,
    },
    correctInput: "low=0, high=8 -> mid=4 (23 < 31) so low=5; next mid=6 (38 > 31) so high=5; mid=5 (31 == 31) index 5 par mila.",
    mockCorrectReply: {
      status: "correct",
      feedback: "Ekdam sahi trace hai! Teeno midpoints (23, 38, 31) aur index 5 bilkul exact hai.",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
    clarificationInput: "middle check karenge",
    mockClarifyReply: {
      status: "needs_clarification",
      feedback: "First step me low aur high indices kya honge aur mid kaise nikaloge?",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
  },
  {
    language: "Tamil",
    incorrectInput: "முதலில் mid = 3 எடுத்து 17 பார்க்கிறேன்.",
    mockIncorrectReply: {
      status: "incorrect",
      feedback: "நல்ல முயற்சி! low = 0 மற்றும் high = 8 உடன் floor((0 + 8) / 2) மதிப்பைச் சரிபார்க்கவும்.",
      misconception: "தொடக்க mid கணக்கீட்டில் சிறிய தவறு",
      hint: "முதலில் floor((0 + 8) / 2) கணக்கிட்டு array[4] மதிப்பை 31 உடன் ஒப்பிடவும்.",
      hint_number: 1,
      should_reveal_solution: false,
    },
    correctInput: "low=0, high=8 -> mid=4(23) -> low=5, mid=6(38) -> high=5, mid=5(31), index 5 இல் 3 படிகளில் கிடைத்தது.",
    mockCorrectReply: {
      status: "correct",
      feedback: "மிகச் சிறப்பு! மூன்று படிகளிலும் 31 என்ற இலக்கை index 5 இல் சரியாகக் கண்டுபிடித்தீர்கள்.",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
    clarificationInput: "நடு உறுப்பைப் பார்ப்பேன்",
    mockClarifyReply: {
      status: "needs_clarification",
      feedback: "தொடக்கத்தில் low மற்றும் high குறியீடுகள் என்னவாக இருக்கும்?",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
  },
  {
    language: "Bengali",
    incorrectInput: "প্রথমে mid = 3 ধরে 17 পরীক্ষা করব।",
    mockIncorrectReply: {
      status: "incorrect",
      feedback: "ভালো চেষ্টা! low = 0 এবং high = 8 ধরে floor((0 + 8) / 2) আবার যাচাই করো।",
      misconception: "প্রথম mid গণনায় ভুল হয়েছে",
      hint: "আগে floor((0 + 8) / 2) হিসাব করে array[4]-কে 31-এর সাথে তুলনা করো।",
      hint_number: 1,
      should_reveal_solution: false,
    },
    correctInput: "low=0, high=8 -> mid=4(23) -> low=5, mid=6(38) -> high=5, mid=5(31), index 5-এ ৩ ধাপে পাওয়া গেল।",
    mockCorrectReply: {
      status: "correct",
      feedback: "দারুণ! তিনটি ধাপেই ৩১ সংখ্যাটি index 5-এ সঠিকভাবে খুঁজে পেয়েছো।",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
    clarificationInput: "মাঝখানের মান দেখব",
    mockClarifyReply: {
      status: "needs_clarification",
      feedback: "শুরুতে low এবং high-এর index কত ধরবে?",
      misconception: null,
      hint: null,
      hint_number: 0,
      should_reveal_solution: false,
    },
  },
];

describe("Multilingual tutor integration (mocked Gemini responses)", () => {
  const sessionIds: string[] = [];

  function makeSession(suffix: string) {
    const id = `multilingual-${suffix}`;
    sessionIds.push(id);
    resetServerSession(id);
    return id;
  }

  beforeEach(() => {
    mockGenerateContent.mockReset();
    process.env.GEMINI_API_KEY = "AIzaSyMultilingualMockKey123456";
  });

  afterEach(() => {
    while (sessionIds.length > 0) {
      resetServerSession(sessionIds.pop());
    }
    delete process.env.GEMINI_API_KEY;
  });

  it("preserves explicit multilingual and script-adaptation rules in the system instruction", () => {
    expect(BINARY_SEARCH_SYSTEM_INSTRUCTION).toContain(
      "AUTOMATIC MULTILINGUAL & SCRIPT ADAPTATION"
    );
    expect(BINARY_SEARCH_SYSTEM_INSTRUCTION).toContain("Hinglish");
    expect(BINARY_SEARCH_SYSTEM_INSTRUCTION).toContain("Devanagari Hindi");
    expect(BINARY_SEARCH_SYSTEM_INSTRUCTION).toContain("Tamil");
    expect(BINARY_SEARCH_SYSTEM_INSTRUCTION).toContain("Bengali");
    expect(BINARY_SEARCH_SYSTEM_INSTRUCTION).toContain(
      "retain the language previously established in <conversation_history>"
    );
    expect(BINARY_SEARCH_SYSTEM_INSTRUCTION).toContain(
      "Keep JSON keys and the \"status\" enum strictly in English"
    );
  });

  it.each(LANGUAGE_CASES)(
    "handles $language input/response scripts and enforces identical turn/hint limits",
    async (testCase) => {
      const sessionId = makeSession(testCase.language.toLowerCase());

      // Turn 1: Neutral clarification in target language -> clarificationUsed=true, hintsUsed=0
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify(testCase.mockClarifyReply),
      });
      const turn1Res = await tutorPost(
        new Request("http://localhost:3000/api/tutor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "submit",
            message: testCase.clarificationInput,
            session_id: sessionId,
          }),
        })
      );
      const turn1Data = await turn1Res.json();

      expect(turn1Res.status).toBe(200);
      expect(turn1Data.status).toBe("needs_clarification");
      expect(turn1Data.feedback).toBe(testCase.mockClarifyReply.feedback);
      expect(turn1Res.headers.get("X-MindBridge-Turns")).toBe("1/3");
      expect(turn1Res.headers.get("X-MindBridge-Hints")).toBe("0/2");
      expect(turn1Res.headers.get("X-MindBridge-Clarification-Used")).toBe(
        "true"
      );

      // Verify exact student script reached the Gemini prompt
      expect(mockGenerateContent.mock.calls[0]?.[0]?.contents).toContain(
        testCase.clarificationInput
      );

      // Turn 2: Incorrect reasoning in target language -> Hint 1 preserved in target language
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          ...testCase.mockIncorrectReply,
          hint_number: 2, // Attempt to skip ahead must be overridden to 1 by policy
        }),
      });
      const turn2Res = await tutorPost(
        new Request("http://localhost:3000/api/tutor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "submit",
            message: testCase.incorrectInput,
            session_id: sessionId,
          }),
        })
      );
      const turn2Data = await turn2Res.json();

      expect(turn2Res.status).toBe(200);
      expect(turn2Data.feedback).toBe(testCase.mockIncorrectReply.feedback);
      expect(turn2Data.hint).toBe(testCase.mockIncorrectReply.hint);
      expect(turn2Data.hint_number).toBe(1);
      expect(turn2Res.headers.get("X-MindBridge-Turns")).toBe("2/3");
      expect(turn2Res.headers.get("X-MindBridge-Hints")).toBe("1/2");

      // Turn 3: Correct reasoning in target language -> immediately completes run
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify(testCase.mockCorrectReply),
      });
      const turn3Res = await tutorPost(
        new Request("http://localhost:3000/api/tutor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "submit",
            message: testCase.correctInput,
            session_id: sessionId,
          }),
        })
      );
      const turn3Data = await turn3Res.json();

      expect(turn3Res.status).toBe(200);
      expect(turn3Data.status).toBe("correct");
      expect(turn3Data.feedback).toBe(testCase.mockCorrectReply.feedback);
      expect(turn3Res.headers.get("X-MindBridge-Turns")).toBe("3/3");
      expect(turn3Res.headers.get("X-MindBridge-Completed")).toBe("true");
    }
  );
});
