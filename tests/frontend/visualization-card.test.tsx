// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { VisualizationCard } from "@/components/learning/visualizations/VisualizationCard";
import type { Visualization } from "@/lib/visualizations/schema";

const base: Visualization = { playback: "worked", plan: {
  version: 1, type: "algorithm", title: "Small sort", description: "Compare then swap neighboring items.",
  algorithm: "bubble", values: [2, 1],
} };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("navigates independently through comparisons, swaps, the timeline and restart", () => {
  render(<><VisualizationCard visualization={base} /><VisualizationCard visualization={{
    ...base, plan: { ...base.plan, title: "Second card" },
  }} /></>);
  const first = within(screen.getByRole("region", { name: "Small sort" }));
  const second = within(screen.getByRole("region", { name: "Second card" }));
  fireEvent.click(first.getByRole("button", { name: "Next" }));
  expect(first.getByText("Step 2 of 4")).toBeVisible();
  expect(second.getByText("Step 1 of 4")).toBeVisible();
  expect(first.getByText(/Compare: 0, 1/)).toBeVisible();
  fireEvent.change(first.getByRole("slider", { name: "Timeline" }), { target: { value: "4" } });
  expect(first.getByRole("button", { name: "Next" })).toBeDisabled();
  fireEvent.click(first.getByRole("button", { name: "Previous" }));
  expect(first.getByText("Step 3 of 4")).toBeVisible();
  fireEvent.click(first.getByRole("button", { name: "Restart" }));
  expect(first.getByText("Step 1 of 4")).toBeVisible();
});

it("plays at the selected speed, pauses when collapsed, and cleans up timers when removed", () => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([new DOMRect()] as unknown as DOMRectList);
  const { unmount } = render(<VisualizationCard visualization={base} />);
  fireEvent.change(screen.getByRole("combobox", { name: "Speed" }), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  act(() => vi.advanceTimersByTime(575));
  expect(screen.getByText("Step 2 of 4")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Collapse visualization" }));
  expect(vi.getTimerCount()).toBe(0);
  fireEvent.click(screen.getByRole("button", { name: "Expand visualization" }));
  expect(screen.getByRole("button", { name: "Play" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("omits autoplay for reduced motion and omits all playback controls for static diagrams", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const { rerender } = render(<VisualizationCard visualization={base} />);
  expect(screen.queryByRole("button", { name: "Play" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  rerender(<VisualizationCard visualization={{ playback: "guided", plan: {
    version: 1, title: "Static graph", description: "Two nodes have one weighted edge.",
    type: "graph", directed: true, nodes: [{ id: "a", value: "The longer node name" }, { id: "b", value: "B" }],
    edges: [["a", "b", 7]], action: "static",
  } }} />);
  expect(screen.getByRole("img", { name: "Static graph" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
  const descriptions = screen.getByText("Read nodes and relationships");
  fireEvent.click(descriptions);
  expect(screen.getByText("The longer node name → B · weight 7")).toBeVisible();
});
