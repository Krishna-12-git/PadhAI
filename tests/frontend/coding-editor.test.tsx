// @vitest-environment jsdom
import { isolateHistory } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { CodingTutorWorkspace } from "@/components/learning/CodingTutorWorkspace";
import { MAX_CODE_CHARS, type CodingTutorRequest } from "@/lib/backend/coding-tutor-contract";

const sample = "def double(n):\n    return n + n";
const snippet = "print(double(2))";
const solution = {
  mode: "solution", approach: "Use a helper.", source_code: "def helper(n):\n    return n * 2",
  explanation: ["Multiply n by two."], dry_run: "2 returns 4.", time_complexity: "O(1)",
  space_complexity: "O(1)", edge_cases: ["Zero returns zero."],
};

function reply({ switched = false, preset = false, snippetText = null }: {
  switched?: boolean; preset?: boolean; snippetText?: string | null;
} = {}) {
  return Response.json({ mode: "discussion", feedback: switched ? "Let's discuss the new topic." : "Consider an example.", hint: null, snippet: snippetText }, {
    headers: {
      "X-PadhAI-Active-Problem": "true",
      "X-PadhAI-Topic": switched ? "Threads" : "Functions",
      ...(switched ? { "X-PadhAI-Topic-Switched": "true" } : {}),
      ...(preset ? { "X-PadhAI-Preset": "binary-search-31" } : {}),
    },
  });
}

function mockTutor(handler: (input: CodingTutorRequest, index: number) => Response | Promise<Response> = () => reply()) {
  const calls: CodingTutorRequest[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const input = JSON.parse(String(init?.body)) as CodingTutorRequest;
    calls.push(input);
    return handler(input, calls.length);
  });
  return calls;
}

const button = (name: string) => screen.getByRole("button", { name });
const composer = () => screen.getByRole("textbox", { name: "Your message" });
const language = () => screen.getByLabelText("Language", { exact: true });

function editor() {
  return EditorView.findFromDOM(screen.getByRole("textbox", { name: "Source editor" }))!;
}

function edit(text: string) {
  const view = editor();
  act(() => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, annotations: isolateHistory.of("full") }));
}

async function openEditor() {
  fireEvent.click(button("Open code editor"));
  await screen.findByRole("textbox", { name: "Source editor" });
}

async function chat(text: string) {
  fireEvent.change(composer(), { target: { value: text } });
  fireEvent.submit(button("Send message").closest("form")!);
  await waitFor(() => expect(composer()).toHaveValue(""));
}

describe("Phase 2 coding workspace", () => {
  beforeEach(() => {
    localStorage.clear();
    // CodeMirror requests text rectangles for selection drawing in a real browser.
    document.documentElement.removeAttribute("data-theme");
    if (!Range.prototype.getClientRects) Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  });

  it("opens on demand, retains discussion and drafts on collapse, and supports workspace controls", async () => {
    const calls = mockTutor();
    render(<CodingTutorWorkspace />);
    expect(screen.queryByRole("textbox", { name: "Source editor" })).not.toBeInTheDocument();
    await chat("How do functions work?");
    await openEditor();
    edit(sample);
    const divider = screen.getByRole("separator", { name: /resize discussion/i });
    fireEvent.keyDown(divider, { key: "ArrowRight" });
    expect(divider).toHaveAttribute("aria-valuenow", "54");
    fireEvent.click(button("Discussion"));
    expect(composer()).toBeInTheDocument();
    expect(button("Discussion")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("Editor"));
    expect(button("Editor")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button("Expand editor"));
    expect(button("Restore split")).toBeInTheDocument();
    fireEvent.click(button("Restore split"));
    fireEvent.click(button("Collapse editor"));
    expect(screen.getByText("How do functions work?")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Source editor" })).not.toBeInTheDocument();
    await openEditor();
    expect(editor().state.doc.toString()).toBe(sample);
    expect(calls).toHaveLength(1);
  });

  it("shares only a deliberately requested dry run and leaves an edited draft independent of its snapshot", async () => {
    let complete!: (response: Response) => void;
    const calls = mockTutor(() => new Promise<Response>((resolve) => { complete = resolve; }));
    render(<CodingTutorWorkspace />);
    await openEditor();
    edit(sample);
    expect(calls).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Run Code" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Custom input/)).not.toBeInTheDocument();
    fireEvent.click(button("Request Educational Dry Run"));
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ action: "discuss", code: sample, walkthrough: true, code_language: "python" });
    edit("print(42)");
    complete(Response.json({
      mode: "discussion", feedback: "Start with the parameter.", hint: null, snippet: null,
      walkthrough: { version: 1, origin: "illustrative", playback: "guided", source: sample, language: "python",
        steps: [{ line: 1, explanation: "Inspect the parameter." }] },
    }, { headers: { "X-PadhAI-Active-Problem": "true" } }));
    await screen.findByRole("region", { name: "Educational Dry Run" });
    expect(screen.getByRole("list", { name: "Source snapshot" })).toHaveTextContent("def double(n):");
    expect(editor().state.doc.toString()).toBe("print(42)");
    expect(calls).toHaveLength(1);
  });

  it("resizes by pointer delta, clamps the split, and releases capture on cancellation", async () => {
    mockTutor();
    render(<CodingTutorWorkspace />);
    await openEditor();
    const handle = screen.getByRole("separator");
    vi.spyOn(handle.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(40, 0, 1020, 200));
    vi.spyOn(handle, "getBoundingClientRect").mockReturnValue(new DOMRect(550, 0, 20, 200));
    const capture = vi.fn();
    const release = vi.fn();
    Object.assign(handle, { setPointerCapture: capture, releasePointerCapture: release, hasPointerCapture: () => true });
    fireEvent.pointerDown(handle, { pointerId: 1, button: 2, isPrimary: true, clientX: 555 });
    expect(capture).not.toHaveBeenCalled();
    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, isPrimary: true, clientX: 555 });
    expect(capture).toHaveBeenCalledWith(1);
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 555 });
    expect(handle).toHaveAttribute("aria-valuenow", "51");
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 615 });
    expect(handle).toHaveAttribute("aria-valuenow", "57");
    fireEvent.pointerMove(handle, { pointerId: 2, clientX: 900 });
    expect(handle).toHaveAttribute("aria-valuenow", "57");
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 800 });
    expect(handle).toHaveAttribute("aria-valuenow", "65");
    fireEvent.pointerDown(handle, { pointerId: 3, button: 0, isPrimary: true, clientX: 800 });
    fireEvent.pointerCancel(handle, { pointerId: 3 });
    expect(release.mock.calls).toEqual([[1], [3]]);
    fireEvent.pointerMove(handle, { pointerId: 3, clientX: 500 });
    expect(handle).toHaveAttribute("aria-valuenow", "65");
  });

  it("keeps undo history per language and opens editor search", async () => {
    mockTutor();
    render(<CodingTutorWorkspace />);
    await openEditor();
    edit(sample);
    fireEvent.change(language(), { target: { value: "javascript" } });
    edit("const n = 2;");
    fireEvent.change(language(), { target: { value: "python" } });
    fireEvent.click(button("Undo"));
    expect(editor().state.doc.toString()).toBe("");
    fireEvent.click(button("Redo"));
    expect(editor().state.doc.toString()).toBe(sample);
    fireEvent.click(button("Find in code"));
    expect(await screen.findByRole("textbox", { name: "Find" })).toBeInTheDocument();
    fireEvent.change(language(), { target: { value: "javascript" } });
    expect(editor().state.doc.toString()).toBe("const n = 2;");
  });

  it("preserves independent language drafts, applies starters explicitly, and rejects oversized edits", async () => {
    const calls = mockTutor();
    render(<CodingTutorWorkspace />);
    await openEditor();
    expect(editor().state.doc.toString()).toBe("");
    edit(sample);
    expect(button("Add starter")).toBeDisabled();
    fireEvent.change(language(), { target: { value: "java" } });
    expect(screen.getByText("Main.java")).toBeInTheDocument();
    expect(editor().state.doc.toString()).toBe("");
    fireEvent.click(button("Add starter"));
    expect(editor().state.doc.toString()).toContain("class Main");
    fireEvent.change(language(), { target: { value: "python" } });
    expect(editor().state.doc.toString()).toBe(sample);
    edit("x".repeat(MAX_CODE_CHARS));
    expect(editor().state.doc.length).toBe(MAX_CODE_CHARS);
    edit("x".repeat(MAX_CODE_CHARS + 1));
    expect(editor().state.doc.length).toBe(MAX_CODE_CHARS);
    expect(await screen.findByText(/draft limit reached/i)).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("shares exact code and language only through explicit discussion, and preserves question and source on failure", async () => {
    const calls = mockTutor((_input, index) => index === 2
      ? Response.json({ error: "Try again.", ok: false }, { status: 502 }) : reply());
    render(<CodingTutorWorkspace />);
    await openEditor();
    edit(sample);
    await chat("Explain the general concept.");
    expect(calls[0]).not.toHaveProperty("code");
    const question = screen.getByLabelText(/what would you like to discuss/i);
    fireEvent.change(question, { target: { value: "Why is this result wrong?" } });
    fireEvent.click(button("Discuss My Code"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again.");
    expect(question).toHaveValue("Why is this result wrong?");
    expect(editor().state.doc.toString()).toBe(sample);
    expect(calls[1]).toEqual({
      action: "discuss", message: "Why is this result wrong?", code: sample, code_language: "python",
      session_id: calls[0].session_id, expect_active: true,
    });
    fireEvent.click(button("Discuss My Code"));
    await waitFor(() => expect(question).toHaveValue(""));
    expect(calls[2]).toEqual(calls[1]);
    expect(editor().state.doc.toString()).toBe(sample);
  });

  it("requires a language and appends snippets and worked solutions without overwriting the draft", async () => {
    const calls = mockTutor((input) => input.action === "get_solution"
      ? Response.json(solution) : reply({ snippetText: snippet }));
    render(<CodingTutorWorkspace />);
    await openEditor();
    edit(sample);
    await chat("Can you give me a hint?");
    fireEvent.click(button("Add to editor"));
    expect(editor().state.doc.toString()).toBe(sample);
    expect(button("Append to main.py")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Matching language for this code"), { target: { value: "python" } });
    fireEvent.click(button("Append to main.py"));
    expect(editor().state.doc.toString()).toBe(sample + "\n\n" + snippet);
    fireEvent.click(button("Get Solution"));
    await screen.findByRole("heading", { name: "Worked solution" });
    const add = screen.getAllByRole("button", { name: "Add to editor" }).at(-1)!;
    fireEvent.click(add);
    fireEvent.change(screen.getByLabelText("Matching language for this code"), { target: { value: "python" } });
    fireEvent.click(button("Append to main.py"));
    expect(editor().state.doc.toString()).toBe(sample + "\n\n" + snippet + "\n\n" + solution.source_code);
    expect(calls.map((input) => input.action)).toEqual(["discuss", "get_solution"]);
  });

  it("retains but quarantines code across topic changes and resets", async () => {
    const calls = mockTutor((input) => {
      if (input.action === "reset") return Response.json({ ok: true, reset: true });
      return reply({ switched: input.action === "discuss" && input.message === "Switch to threads." });
    });
    render(<CodingTutorWorkspace />);
    await openEditor();
    edit(sample);
    fireEvent.click(button("Discuss My Code"));
    await screen.findByText("Consider an example.");
    await chat("Switch to threads.");
    expect(screen.getByText(/draft belongs to a previous/i)).toBeInTheDocument();
    expect(button("Discuss My Code")).toBeDisabled();
    expect(calls[1]).not.toHaveProperty("code");
    expect(editor().state.doc.toString()).toBe(sample);
    edit("");
    fireEvent.click(button("Undo"));
    expect(editor().state.doc.toString()).toBe(sample);
    expect(button("Discuss My Code")).toBeDisabled();
    fireEvent.click(button("Use this draft here"));
    expect(button("Discuss My Code")).toBeEnabled();
    fireEvent.click(button("New Conversation"));
    await waitFor(() => expect(button("New Conversation")).toBeEnabled());
    expect(button("Discuss My Code")).toBeDisabled();
    expect(editor().state.doc.toString()).toBe(sample);
    expect(calls.map((input) => input.action)).toEqual(["discuss", "discuss", "reset"]);
  });

  it("keeps the draft alongside the preset-only lab and uses the global theme control", async () => {
    const calls = mockTutor((input) => reply({ preset: input.action === "discuss" && input.preset === "binary-search-31" }));
    const user = userEvent.setup();
    render(<><ThemeToggle /><CodingTutorWorkspace /></>);
    await openEditor();
    edit(sample);
    await user.click(button("Switch to dark theme"));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(editor().state.doc.toString()).toBe(sample);
    await user.click(button("Switch to light theme"));
    expect(document.documentElement.dataset.theme).toBe("light");
    await user.click(button("Practice Binary Search"));
    fireEvent.submit(button("Send message").closest("form")!);
    await user.click(await screen.findByRole("button", { name: "Open Binary Search Lab" }));
    expect(await screen.findByText(/scripted trace/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Source editor" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /back to conversation/i }));
    expect(editor().state.doc.toString()).toBe(sample);
    expect(calls[0]).toMatchObject({ action: "discuss", preset: "binary-search-31" });
    expect(calls[0]).not.toHaveProperty("code");
  });
});
