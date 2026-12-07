// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WalkthroughCard } from "@/components/learning/visualizations/WalkthroughCard";
import type { EducationalWalkthrough } from "@/lib/visualizations/walkthrough";

const walkthrough: EducationalWalkthrough = {
  version: 1, origin: "illustrative", playback: "worked", source: "def visit():\n    return '<img src=x>'",
  steps: [
    { line: 1, call: "visit()", explanation: "Enter the function." },
    { line: 2, returns: true, explanation: "<img src=x> is plain text.", output: "<img src=x>" },
  ],
};

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("replays independently with positioned source, safe plain text, completion and restart", () => {
  render(<><WalkthroughCard walkthrough={walkthrough} /><WalkthroughCard walkthrough={walkthrough} /></>);
  const [a, b] = screen.getAllByRole("region", { name: "Educational Dry Run" });
  const first = within(a);
  fireEvent.click(first.getByRole("button", { name: "Next" }));
  expect(first.getByText(/End of walkthrough/)).toBeVisible();
  expect(within(b).getByText("Step 1 of 2")).toBeVisible();
  expect(a.querySelector('[aria-current="step"]')).toHaveTextContent("return");
  expect(a.querySelector("img")).toBeNull();
  fireEvent.change(first.getByRole("slider"), { target: { value: "1" } });
  expect(first.getByText("Step 1 of 2")).toBeVisible();
  fireEvent.click(first.getByRole("button", { name: "Next" }));
  fireEvent.click(first.getByRole("button", { name: "Restart" }));
  expect(first.getByText("Step 1 of 2")).toBeVisible();
});

it("pauses autoplay, responds to speed, and cancels timers after the topic changes", () => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([new DOMRect()] as unknown as DOMRectList);
  const view = render(<WalkthroughCard walkthrough={walkthrough} />);
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  expect(vi.getTimerCount()).toBe(0);
  fireEvent.change(screen.getByRole("combobox", { name: "Speed" }), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  act(() => vi.advanceTimersByTime(650));
  expect(screen.getByText("Step 2 of 2")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  view.rerender(<WalkthroughCard walkthrough={walkthrough} current={false} />);
  expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
  expect(screen.getByText(/Previous learning topic/)).toBeVisible();
  expect(vi.getTimerCount()).toBe(0);
});

it("respects reduced motion, provides accessible playback and ignores invalid guided results", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const view = render(<WalkthroughCard walkthrough={walkthrough} />);
  expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
  expect(screen.getByRole("slider", { name: "Dry run timeline" })).toHaveAttribute("aria-valuetext", "Step 1 of 2");
  expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  view.rerender(<WalkthroughCard walkthrough={{ ...walkthrough, playback: "guided" }} />);
  expect(screen.queryByRole("region", { name: "Educational Dry Run" })).toBeNull();
});
