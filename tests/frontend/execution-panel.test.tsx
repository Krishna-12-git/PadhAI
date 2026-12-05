// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ExecutionPanel } from "@/components/learning/editor/ExecutionPanel";

const result = { status: "runtime_error", stdout: "first\n  second", stderr: "<script>error</script>", diagnostics: null,
  exit_code: 1, time_seconds: null, memory_kb: null, truncated: false };
const button = (name: string) => screen.getByRole("button", { name });
const props = { source: "print(input())", language: "python" as const, canDiscuss: true };

it("runs exactly once with source and multiline stdin, safely renders output, and shares only on explicit intent", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(result));
  const discuss = vi.fn().mockResolvedValue(true);
  render(<ExecutionPanel {...props} onDiscuss={discuss} />);
  fireEvent.change(screen.getByLabelText("Custom input (stdin)"), { target: { value: "secret input\nnext" } });
  fireEvent.click(button("Run Code"));
  fireEvent.click(button("Run Code"));
  expect(await screen.findByText("Runtime error · Python")).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0]?.[0]).toBe("/api/execute");
  expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toMatchObject({
    run_id: expect.any(String), source: props.source, stdin: "secret input\nnext", language: "python",
  });
  expect(screen.getByLabelText("Standard output")).toHaveProperty("textContent", "first\n  second");
  expect(screen.getByLabelText("Standard error").querySelector("script")).toBeNull();
  expect(screen.queryByText("Execution time")).not.toBeInTheDocument();
  expect(discuss).not.toHaveBeenCalled();
  fireEvent.click(button("Discuss Execution Result"));
  expect(discuss).toHaveBeenCalledWith({
    code: props.source, language: "python", message: expect.not.stringContaining("<script>error</script>"),
    executionContext: { status: "runtime_error", stdout: result.stdout, stderr: result.stderr, diagnostics: null },
  });
  expect(discuss.mock.calls[0]?.[0].message).not.toContain("secret input");
  fireEvent.click(button("Clear output"));
  expect(screen.queryByLabelText("Standard output")).not.toBeInTheDocument();
});

it("marks output stale when language, source, or input changes during or after execution", async () => {
  let finish!: (response: Response) => void;
  vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  const discuss = vi.fn();
  const { rerender } = render(<ExecutionPanel {...props} onDiscuss={discuss} />);
  fireEvent.click(button("Run Code"));
  rerender(<ExecutionPanel {...props} language="java" onDiscuss={discuss} />);
  await act(async () => finish(Response.json(result)));
  expect(screen.getByText(/earlier source/)).toBeInTheDocument();
  expect(button("Discuss Execution Result")).toBeDisabled();
  rerender(<ExecutionPanel {...props} source="print(2)" onDiscuss={discuss} />);
  expect(button("Discuss Execution Result")).toBeDisabled();
  rerender(<ExecutionPanel {...props} onDiscuss={discuss} />);
  expect(button("Discuss Execution Result")).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Custom input (stdin)"), { target: { value: "changed" } });
  expect(button("Discuss Execution Result")).toBeDisabled();
  expect(discuss).not.toHaveBeenCalled();
});

it("ignores stale responses after stopping locally and after a topic reset", async () => {
  const pending: { signal?: AbortSignal | null; finish: (r: Response) => void }[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((_url, options) => new Promise((resolve) => {
    pending.push({ signal: options?.signal, finish: resolve });
  }));
  const { rerender } = render(<ExecutionPanel key="old" {...props} onDiscuss={vi.fn()} />);
  fireEvent.click(button("Run Code"));
  fireEvent.click(button("Stop waiting"));
  expect(pending[0].signal?.aborted).toBe(true);
  expect(screen.getByRole("alert")).toHaveTextContent("remote job may still be running");
  fireEvent.click(button("Run Code"));
  rerender(<ExecutionPanel key="new" {...props} onDiscuss={vi.fn()} />);
  expect(pending[1].signal?.aborted).toBe(true);
  await act(async () => pending.forEach(({ finish }) => finish(Response.json(result))));
  expect(screen.queryByText("Runtime error · Python")).not.toBeInTheDocument();
});

it("shows provider failure messages without treating them as program output", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    status: "provider_unavailable", message: "Execution is not configured.",
  }, { status: 503 }));
  render(<ExecutionPanel {...props} onDiscuss={vi.fn()} />);
  fireEvent.click(button("Run Code"));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Execution is not configured."));
  expect(screen.queryByRole("button", { name: "Discuss Execution Result" })).not.toBeInTheDocument();
});
