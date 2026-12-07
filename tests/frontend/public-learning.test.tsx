import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CodingTutorApp } from "@/components/learning/CodingTutorApp";
import { PublicLearning } from "@/components/learning/PublicLearning";

const button = (name: string | RegExp) => screen.getByRole("button", { name });

it("presents honest public milestones and opens curated lessons with the keyboard-facing entry", async () => {
  const request = vi.spyOn(globalThis, "fetch");
  render(<CodingTutorApp />);
  expect(screen.getByRole("heading", { name: "What’s new" })).toBeVisible();
  expect(screen.getByText(/Live AI tutoring depends on provider eligibility/)).toBeVisible();
  fireEvent.click(button(/Start Learning/));
  const lab = await screen.findByRole("heading", { name: "Learning Lab" });
  expect(lab).toHaveFocus();
  expect(screen.getByText(/Live AI tutoring is unavailable/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Send message" })).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it("grades a curated lesson locally and preserves the separate scripted lab and five-language editor", async () => {
  const request = vi.spyOn(globalThis, "fetch");
  render(<PublicLearning visible />);
  expect(button("Check answer")).toBeDisabled();
  fireEvent.click(screen.getByRole("radio", { name: "C" }));
  fireEvent.click(button("Check answer"));
  expect(screen.getByText(/Correct.*C was pushed last/)).toBeVisible();
  fireEvent.click(button("Linear Search"));
  expect(await screen.findByText("Find 4 in an unsorted list")).toBeVisible();
  expect(button("Check answer")).toBeDisabled();
  fireEvent.click(button("Code editor"));
  expect(await screen.findByText(/Code sharing and execution are unavailable/)).toBeVisible();
  expect(screen.getAllByRole("option")).toHaveLength(5);
  expect(screen.queryByRole("button", { name: "Discuss My Code" })).toBeNull();
  fireEvent.click(button("Binary Search Lab"));
  await waitFor(() => expect(screen.getByText(/Follow a scripted trace/)).toBeVisible());
  expect(request).not.toHaveBeenCalled();
});
