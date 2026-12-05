// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
import { language } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { expect, it, vi } from "vitest";
import { CodeMirrorSurface } from "@/components/learning/editor/CodeMirrorSurface";

const deferred = vi.hoisted(() => {
  let resolvePython!: () => void;
  let startPython!: () => void;
  return {
    started: new Promise<void>((resolve) => { startPython = resolve; }),
    pending: new Promise<void>((resolve) => { resolvePython = resolve; }),
    resolve: () => resolvePython(),
    start: () => startPython(),
  };
});

vi.mock("@codemirror/lang-python", async (importOriginal) => {
  deferred.start();
  await deferred.pending;
  return importOriginal<typeof import("@codemirror/lang-python")>();
});

function activeLanguage() {
  const content = screen.getByRole("textbox", { name: "Source editor" });
  return EditorView.findFromDOM(content)?.state.facet(language)?.name;
}

it("does not apply a delayed parser to another language and reuses it when returning", async () => {
  const callbacks = { onChange: vi.fn(), onLimit: vi.fn() };
  const { rerender, unmount } = render(<CodeMirrorSurface language="python" source="pass" {...callbacks} />);
  await deferred.started;
  expect(activeLanguage()).toBeUndefined();

  rerender(<CodeMirrorSurface language="javascript" source="const a = 1;" {...callbacks} />);
  await waitFor(() => expect(activeLanguage()).toBe("javascript"));
  await act(async () => { deferred.resolve(); await import("@codemirror/lang-python"); });
  expect(activeLanguage()).toBe("javascript");
  expect(callbacks.onChange).not.toHaveBeenCalled();

  rerender(<CodeMirrorSurface language="python" source="pass" {...callbacks} />);
  await waitFor(() => expect(activeLanguage()).toBe("python"));
  expect(screen.getByRole("textbox", { name: "Source editor" })).toHaveTextContent("pass");
  unmount();
  expect(screen.queryByRole("textbox", { name: "Source editor" })).not.toBeInTheDocument();
});
