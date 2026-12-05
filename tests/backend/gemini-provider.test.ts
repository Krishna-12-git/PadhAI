// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DETERMINISTIC_HINTS } from "@/lib/backend/binary-search-problem";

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

import {
  evaluateBinarySearchAttempt,
  GeminiNotConfiguredError,
  GeminiUpstreamError,
  getGeminiStatus,
} from "@/lib/backend/gemini";

describe("Gemini provider integration & reliability", () => {
  const FAKE_KEY = "AIzaSyMockedGeminiUnitTestKey987654";

  beforeEach(() => {
    mockGenerateContent.mockReset();
    process.env.GEMINI_API_KEY = FAKE_KEY;
    process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  });

  afterEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  });

  it("reports active vs unconfigured status via getGeminiStatus()", () => {
    expect(getGeminiStatus()).toEqual({
      configured: true,
      model: "gemini-3.5-flash-lite",
      phase: "active",
    });

    process.env.GEMINI_API_KEY = "your_gemini_api_key_here";
    expect(getGeminiStatus()).toEqual({
      configured: false,
      model: "gemini-3.5-flash-lite",
      phase: "unconfigured",
    });
  });

  it("throws GeminiNotConfiguredError when API key is missing or placeholder", async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(
      evaluateBinarySearchAttempt({
        message: "mid=4",
        currentTurn: 1,
        priorHintsUsed: 0,
        clarificationUsed: false,
      })
    ).rejects.toBeInstanceOf(GeminiNotConfiguredError);
    expect(mockGenerateContent).not.toHaveBeenCalled();
  });

  it("sends structured prompt and applies policy + secret scrubbing on success", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: JSON.stringify({
        status: "correct",
        feedback: `Awesome! You located 31 cleanly (${FAKE_KEY}).`,
        misconception: null,
        hint: null,
        hint_number: 0,
        should_reveal_solution: false,
      }),
    });

    const result = await evaluateBinarySearchAttempt({
      message: "low=0,high=8,mid=4(23); low=5,high=8,mid=6(38); low=5,high=5,mid=5(31)",
      currentTurn: 1,
      priorHintsUsed: 0,
      clarificationUsed: false,
      history: [{ role: "student", content: "hi" }],
    });

    expect(result.isFallback).toBe(false);
    expect(result.evaluation.status).toBe("correct");
    expect(result.evaluation.feedback).not.toContain(FAKE_KEY);
    expect(result.evaluation.feedback).toContain("[REDACTED]");
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);

    const callArg = mockGenerateContent.mock.calls[0]?.[0];
    expect(callArg.model).toBe("gemini-3.5-flash-lite");
    expect(callArg.contents).toContain("current_turn: 1 of 3");
    expect(callArg.contents).toContain("prior_hints_given: 0 of 2");
    expect(callArg.config.responseMimeType).toBe("application/json");
    expect(callArg.config.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it("handles AbortError/TimeoutError as network_error (502) and respects GEMINI_TIMEOUT_MS budget", async () => {
    process.env.GEMINI_TIMEOUT_MS = "1000";
    const timeoutErr = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    mockGenerateContent.mockImplementationOnce(async () => {
      // Simulate slow call consuming >= 75% of the 1000ms budget -> skip wasteful extra retry
      await new Promise((resolve) => setTimeout(resolve, 780));
      throw timeoutErr;
    });

    await expect(
      evaluateBinarySearchAttempt({
        message: "mid=4",
        currentTurn: 1,
        priorHintsUsed: 0,
        clarificationUsed: false,
      })
    ).rejects.toMatchObject({
      name: "GeminiUpstreamError",
      kind: "network_error",
      httpStatus: 502,
    });
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    delete process.env.GEMINI_TIMEOUT_MS;
  });

  it("retries once on transient failure and succeeds on second attempt", async () => {
    mockGenerateContent
      .mockRejectedValueOnce(new Error("Temporary ECONNRESET"))
      .mockResolvedValueOnce({
        text: JSON.stringify({
          status: "partial",
          feedback: "Good start computing mid = 4.",
          misconception: "Missing second iteration",
          hint: "Compute the next mid with floor((5 + 8) / 2).",
          hint_number: 1,
          should_reveal_solution: false,
        }),
      });

    const result = await evaluateBinarySearchAttempt({
      message: "mid=4 (23)",
      currentTurn: 1,
      priorHintsUsed: 0,
      clarificationUsed: false,
    });

    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(result.isFallback).toBe(false);
    expect(result.evaluation.status).toBe("partial");
    expect(result.evaluation.hint_number).toBe(1);
  });

  it("falls back gracefully on malformed or non-JSON Gemini output", async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: "{broken json",
    });

    const result = await evaluateBinarySearchAttempt({
      message: "mid=4",
      currentTurn: 3,
      priorHintsUsed: 1,
      clarificationUsed: false,
    });

    expect(result.isFallback).toBe(true);
    expect(result.evaluation.should_reveal_solution).toBe(true);
    expect(result.evaluation.hint).toBe(DETERMINISTIC_HINTS.solution);
  });

  it.each([
    {
      err: new Error(`429 RESOURCE_EXHAUSTED quota exceeded (${FAKE_KEY})`),
      kind: "rate_limit",
      status: 429,
      expectedCalls: 1,
    },
    {
      err: new Error("fetch failed ETIMEDOUT"),
      kind: "network_error",
      status: 502,
      expectedCalls: 2,
    },
    {
      err: new Error(`401 API_KEY_INVALID for ${FAKE_KEY}`),
      kind: "invalid_api_key",
      status: 502,
      expectedCalls: 1,
    },
    {
      err: new Error("404 model not found"),
      kind: "model_unavailable",
      status: 502,
      expectedCalls: 1,
    },
    {
      err: new Error("500 internal backend failure"),
      kind: "provider_failure",
      status: 502,
      expectedCalls: 2,
    },
  ])(
    "classifies $kind cleanly without leaking secret keys",
    async ({ err, kind, status, expectedCalls }) => {
      mockGenerateContent.mockRejectedValue(err);

      try {
        await evaluateBinarySearchAttempt({
          message: "mid=4",
          currentTurn: 1,
          priorHintsUsed: 0,
          clarificationUsed: false,
        });
        expect.unreachable("Expected GeminiUpstreamError to be thrown");
      } catch (caught) {
        expect(caught).toBeInstanceOf(GeminiUpstreamError);
        const upstream = caught as GeminiUpstreamError;
        expect(upstream.kind).toBe(kind);
        expect(upstream.httpStatus).toBe(status);
        expect(upstream.message).toContain("No turn was consumed");
        expect(upstream.message).not.toContain(FAKE_KEY);
        expect(mockGenerateContent).toHaveBeenCalledTimes(expectedCalls);
      }
    }
  );
});
