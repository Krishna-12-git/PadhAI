// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MindBridgeApp } from "@/components/learning/MindBridgeApp";
import type { TutorResponse } from "@/types/api";

interface MockTutorHeaders {
  turns: string;
  hints: string;
  clarificationUsed: boolean;
  completed: boolean;
  fallback?: boolean;
}

function makeResponse(
  body: unknown,
  status = 200,
  tutorHeaders?: MockTutorHeaders
): Response {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (tutorHeaders) {
    headers.set("X-MindBridge-Turns", tutorHeaders.turns);
    headers.set("X-MindBridge-Hints", tutorHeaders.hints);
    headers.set(
      "X-MindBridge-Clarification-Used",
      String(tutorHeaders.clarificationUsed)
    );
    headers.set("X-MindBridge-Completed", String(tutorHeaders.completed));
    headers.set("X-MindBridge-Fallback", String(tutorHeaders.fallback ?? false));
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function installDefaultFetchMock(
  tutorHandler: (payload: {
    action?: string;
    message?: string;
    session_id?: string;
  }) => Promise<Response> | Response
) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    if (url.endsWith("/api/health")) {
      return makeResponse({
        ok: true,
        status: "ok",
        service: "PadhAI",
        timestamp: "2026-12-05T10:00:00.000Z",
        gemini: {
          configured: true,
          model: "gemini-3.5-flash-lite",
          phase: "active",
        },
      });
    }

    if (url.endsWith("/api/tutor")) {
      const parsed = JSON.parse(String(init?.body ?? "{}")) as {
        action?: string;
        message?: string;
        session_id?: string;
      };
      if (parsed.action === "reset") {
        return makeResponse({ ok: true, reset: true });
      }
      return await tutorHandler(parsed);
    }

    throw new Error(`Unexpected fetch URL: ${url}`);
  });
}

describe("PadhAI Frontend UI & Interactive Flow", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("renders landing page, enters Challenge stage, and supports array inspection & concept toggle", async () => {
    installDefaultFetchMock(() =>
      makeResponse({ ok: false, error: "unused" }, 500)
    );
    const user = userEvent.setup();

    render(<MindBridgeApp />);

    expect(
      screen.getByRole("heading", { name: /Learn differently\./i })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByText("AI Tutor Online").length).toBeGreaterThan(0)
    );

    await user.click(screen.getByRole("button", { name: /Start Learning/i }));

    expect(screen.getByText("Attempts left: 3/3")).toBeInTheDocument();
    expect(screen.getByText("Hints: 0/2")).toBeInTheDocument();
    expect(screen.getByText("Clarification: 1 left")).toBeInTheDocument();

    // Accessible concept refresher toggle
    const refresherBtn = screen.getByRole("button", {
      name: /Optional concept refresher/i,
    });
    expect(refresherBtn).toHaveAttribute("aria-expanded", "false");
    await user.click(refresherBtn);
    expect(refresherBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Compute the middle index with floor division/i)).toBeInTheDocument();

    // Array tile exploration & quick insert
    const tile4 = screen.getByRole("button", { name: "Index 4, value 23" });
    await user.click(tile4);
    expect(tile4).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: /Insert idx 4 \(23\)/i }));
    expect(
      screen.getByLabelText("Your Binary Search Reasoning")
    ).toHaveValue("array[4] = 23");
  });

  it("shows loading indicator during pending submission and handles API errors gracefully without consuming turns", async () => {
    let rejectRequest!: (reason?: unknown) => void;
    let resolveSecond!: (res: Response) => void;
    let callCount = 0;

    installDefaultFetchMock(
      () =>
        new Promise<Response>((resolve, reject) => {
          callCount += 1;
          if (callCount === 1) {
            rejectRequest = reject;
          } else {
            resolveSecond = resolve;
          }
        })
    );
    const user = userEvent.setup();

    render(<MindBridgeApp />);
    await user.click(screen.getByRole("button", { name: /Start Learning/i }));

    const textarea = screen.getByLabelText("Your Binary Search Reasoning");
    await user.type(textarea, "low=0, high=8, mid=4");
    await user.click(screen.getByRole("button", { name: "Submit Answer" }));

    // Loading state visible while request is pending
    expect(screen.getByRole("button", { name: "Evaluating..." })).toBeDisabled();
    expect(screen.getByText("Evaluating your reasoning...")).toBeInTheDocument();

    await act(async () => {
      rejectRequest(new Error("Gemini provider rate limit reached."));
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("AI Provider Fallback Notice");
    expect(alert).toHaveTextContent("Gemini provider rate limit reached.");
    // No turn consumed on error
    expect(screen.getByText("Attempts left: 3/3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit Answer" })).toBeEnabled();

    // Keyboard shortcut submission (Ctrl+Enter) works cleanly
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });
    expect(screen.getByText("Evaluating your reasoning...")).toBeInTheDocument();

    const hint1Response: TutorResponse = {
      status: "partial",
      feedback: "Great start inspecting index 4!",
      misconception: null,
      hint: "Compute the next midpoint for low = 5 and high = 8.",
      hint_number: 1,
      should_reveal_solution: false,
    };
    await act(async () => {
      resolveSecond(
        makeResponse(hint1Response, 200, {
          turns: "1/3",
          hints: "1/2",
          clarificationUsed: false,
          completed: false,
        })
      );
    });

    expect(await screen.findByText("Great start inspecting index 4!")).toBeInTheDocument();
    expect(screen.getByText("Hint 1 of 2")).toBeInTheDocument();
    expect(screen.getByText("Attempts left: 2/3")).toBeInTheDocument();
    expect(screen.getByText("Hints: 1/2")).toBeInTheDocument();
  });

  it("walks through Developing understanding summary, Execution Lab 5-language switching & controls, and Start New Run reset", async () => {
    let tutorStep = 0;
    const fetchSpy = installDefaultFetchMock(() => {
      tutorStep += 1;
      if (tutorStep === 1) {
        return makeResponse(
          {
            status: "incorrect",
            feedback: "Recheck the second midpoint between 5 and 8.",
            misconception: "Used high=7 instead of 8",
            hint: "Calculate floor((5 + 8) / 2).",
            hint_number: 1,
            should_reveal_solution: false,
          } satisfies TutorResponse,
          200,
          {
            turns: "1/3",
            hints: "1/2",
            clarificationUsed: false,
            completed: false,
          }
        );
      }

      return makeResponse(
        {
          status: "correct",
          feedback: "Spot on! Target 31 is found at index 5 in 3 steps.",
          misconception: null,
          hint: null,
          hint_number: 0,
          should_reveal_solution: false,
        } satisfies TutorResponse,
        200,
        {
          turns: "2/3",
          hints: "1/2",
          clarificationUsed: false,
          completed: true,
        }
      );
    });

    const user = userEvent.setup();
    const clipboardSpy = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    render(<MindBridgeApp />);
    await user.click(screen.getByRole("button", { name: /Start Learning/i }));

    // Turn 1 (incorrect -> Hint 1)
    await user.type(
      screen.getByLabelText("Your Binary Search Reasoning"),
      "mid=4 then high=7"
    );
    await user.click(screen.getByRole("button", { name: "Submit Answer" }));
    expect(await screen.findByText("Misconception noticed")).toBeInTheDocument();
    expect(screen.getByText("Used high=7 instead of 8")).toBeInTheDocument();

    // Turn 2 (correct -> unlocks Execution Lab & Reflection, locks form)
    await user.type(
      screen.getByLabelText("Your Binary Search Reasoning"),
      "mid=4(23)->low=5, mid=6(38)->high=5, mid=5(31) index 5"
    );
    await user.click(screen.getByRole("button", { name: "Submit Answer" }));
    expect(
      await screen.findByText(
        "Run complete! Ready to explore the scripted Binary Search walkthrough."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("Submission locked")).toBeInTheDocument();
    expect(screen.getByLabelText("Your Binary Search Reasoning")).toBeDisabled();

    // Open Binary Search Lab (dynamically loaded stage)
    await user.click(screen.getByRole("button", { name: /Open Binary Search Lab/i }));
    expect(
      await screen.findByRole("heading", { name: "Explore Binary Search step by step." })
    ).toBeInTheDocument();

    // Advance 3 steps (to Step 4 / index 3 where mid = 4 is computed)
    const nextBtn = screen.getByRole("button", { name: /Next/i });
    await user.click(nextBtn);
    await user.click(nextBtn);
    await user.click(nextBtn);
    expect(screen.getByText("Step 4 / 16")).toBeInTheDocument();

    // Switch languages while preserving current step & persisting localStorage
    const langGroup = screen.getByRole("group", {
      name: "Select programming language",
    });
    const cppButton = within(langGroup).getByRole("button", { name: "C++" });
    await user.click(cppButton);
    expect(cppButton).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("mindbridge-execution-lang")).toBe("cpp");
    expect(screen.getByText("binary_search.cpp")).toBeInTheDocument();
    expect(screen.getByText("Step 4 / 16")).toBeInTheDocument();
    expect(
      screen.getByText("Shared execution state · switches preserve Step 4")
    ).toBeInTheDocument();

    // Copy Code button works
    await user.click(screen.getByRole("button", { name: "Copy C++ code" }));
    expect(clipboardSpy).toHaveBeenCalledTimes(1);
    expect(clipboardSpy.mock.calls[0]?.[0]).toContain("static_cast<int>");
    expect(await screen.findByText("Copied ✓")).toBeInTheDocument();

    // Previous, speed selector, timeline slider, First step, and Restart controls
    await user.click(screen.getByRole("button", { name: /Previous/i }));
    expect(screen.getByText("Step 3 / 16")).toBeInTheDocument();
    const speedGroup = screen.getByRole("group", { name: "Playback speed" });
    const fastBtn = within(speedGroup).getByRole("button", { name: "2x" });
    await user.click(fastBtn);
    expect(fastBtn).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "First step" }));
    expect(screen.getByText("Step 1 / 16")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Walkthrough Timeline"), {
      target: { value: "15" },
    });
    expect(screen.getByText("Frame 16 of 16")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Restart/i }));
    expect(screen.getByText("Step 1 / 16")).toBeInTheDocument();

    // Play/Pause auto-advance check with fake timers
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: /Play/i }));
    expect(screen.getByRole("button", { name: /Pause/i })).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText("Step 2 / 16")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Pause/i }));
    vi.useRealTimers();

    // Continue to Reflection Summary (dynamically loaded stage)
    fireEvent.click(
      screen.getByRole("button", { name: /Continue to Reflection/i })
    );
    expect(await screen.findByText("Developing")).toBeInTheDocument();
    expect(screen.getByText("What You Understood")).toBeInTheDocument();
    expect(screen.getByText("Area for Improvement")).toBeInTheDocument();
    expect(screen.getByText("Next Learning Step")).toBeInTheDocument();

    // Start New Run (Reflection action) resets everything cleanly
    const resetButtons = screen.getAllByRole("button", { name: "Start New Run" });
    expect(resetButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(resetButtons.at(-1)!);
    expect(screen.getByText("Attempts left: 3/3")).toBeInTheDocument();
    expect(screen.getByText("Hints: 0/2")).toBeInTheDocument();
    expect(screen.getByText("Clarification: 1 left")).toBeInTheDocument();
    expect(screen.getByLabelText("Your Binary Search Reasoning")).toBeEnabled();
    expect(
      fetchSpy.mock.calls.some(
        ([url, req]) =>
          String(url).endsWith("/api/tutor") &&
          String(req?.body).includes('"action":"reset"')
      )
    ).toBe(true);
  });

  it("supports Show Solution immediately and renders Getting Started summary on Reflection", async () => {
    installDefaultFetchMock((payload) => {
      expect(payload.action).toBe("reveal_solution");
      return makeResponse(
        {
          status: "incorrect",
          feedback:
            "Worked solution revealed. Review the complete Binary Search trace for finding target 31.",
          misconception: null,
          hint: null,
          hint_number: 0,
          should_reveal_solution: true,
        } satisfies TutorResponse,
        200,
        {
          turns: "1/3",
          hints: "0/2",
          clarificationUsed: false,
          completed: true,
        }
      );
    });

    const user = userEvent.setup();
    render(<MindBridgeApp />);
    await user.click(screen.getByRole("button", { name: /Start Learning/i }));

    await user.click(screen.getByRole("button", { name: "Show Solution" }));

    // Immediately transitions to Execution Lab unlocked
    expect(
      await screen.findByRole("heading", { name: "Explore Binary Search step by step." })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Continue to Reflection/i })
    );
    expect(await screen.findByText("Getting Started")).toBeInTheDocument();
    expect(
      screen.getByText("Completed in 1/3 turn(s) · 0/2 hint(s) used")
    ).toBeInTheDocument();
  });

  it("displays server HTTP JSON errors gracefully, supports Turn 1 Demonstrated Understanding, Replay Execution, and theme toggle", async () => {
    let attempt = 0;
    installDefaultFetchMock(() => {
      attempt += 1;
      if (attempt === 1) {
        return makeResponse(
          { ok: false, error: "Rate limit exceeded. Wait before retrying." },
          429
        );
      }
      return makeResponse(
        {
          status: "correct",
          feedback: "Spot on first try!",
          misconception: null,
          hint: null,
          hint_number: 0,
          should_reveal_solution: false,
        } satisfies TutorResponse,
        200,
        {
          turns: "1/3",
          hints: "0/2",
          clarificationUsed: false,
          completed: true,
        }
      );
    });

    const user = userEvent.setup();
    render(<MindBridgeApp />);

    // Accessible theme toggle button
    const themeBtn = screen.getByRole("button", { name: /Switch to dark theme/i });
    expect(themeBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(themeBtn);
    expect(
      screen.getByRole("button", { name: /Switch to light theme/i })
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: /Start Learning/i }));

    const textarea = screen.getByLabelText("Your Binary Search Reasoning");
    await user.type(textarea, "mid=4(23)->low=5, mid=6(38)->high=5, mid=5(31)");
    await user.click(screen.getByRole("button", { name: "Submit Answer" }));

    // Server error displayed without consuming a turn
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Rate limit exceeded. Wait before retrying.");
    expect(screen.getByText("Attempts left: 3/3")).toBeInTheDocument();

    // Retry succeeds -> View Reflection directly from Challenge completion bar
    await user.click(screen.getByRole("button", { name: "Submit Answer" }));
    expect(await screen.findByText("Spot on first try!")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "View Reflection" }));
    expect(
      await screen.findByText("Demonstrated Understanding")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Completed in 1/3 turn(s) · 0/2 hint(s) used")
    ).toBeInTheDocument();

    // Replay Execution button returns to Execution Lab
    await user.click(screen.getByRole("button", { name: "Replay Execution" }));
    expect(
      await screen.findByRole("heading", { name: "Explore Binary Search step by step." })
    ).toBeInTheDocument();
  });

  it("prevents duplicate concurrent submissions and handles non-JSON HTTP gateway errors cleanly", async () => {
    let resolvePending!: (res: Response) => void;
    let tutorCalls = 0;

    installDefaultFetchMock(
      () =>
        new Promise<Response>((resolve) => {
          tutorCalls += 1;
          resolvePending = resolve;
        })
    );

    const user = userEvent.setup();
    render(<MindBridgeApp />);
    await user.click(screen.getByRole("button", { name: /Start Learning/i }));

    const textarea = screen.getByLabelText("Your Binary Search Reasoning");
    await user.type(textarea, "low=0 high=8 mid=4");

    // Fire two submissions in the same synchronous tick before React state disables button
    const submitBtn = screen.getByRole("button", { name: "Submit Answer" });
    fireEvent.click(submitBtn);
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });

    expect(tutorCalls).toBe(1);

    await act(async () => {
      resolvePending(
        new Response("<html>502 Bad Gateway</html>", {
          status: 502,
          headers: { "Content-Type": "text/html" },
        })
      );
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Request failed with status 502");
    expect(screen.getByText("Attempts left: 3/3")).toBeInTheDocument();
    // Draft input remains preserved on error so student can retry without retyping
    expect(textarea).toHaveValue("low=0 high=8 mid=4");
  });
});
