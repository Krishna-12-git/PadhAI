import type { VisualizationPlan } from "@/lib/visualizations/schema";

type Lesson = {
  title: string;
  explanation: string;
  plan: VisualizationPlan;
  question: string;
  options: readonly string[];
  answer: number;
  rationale: string;
};

export const PUBLIC_LESSONS: readonly Lesson[] = [
  {
    title: "Stacks",
    explanation: "Think of a stack of plates. Push adds an item to the top. Pop removes the top item. The most recently added item comes out first, so stacks are useful for undo history.",
    plan: { version: 1, type: "linear", title: "Push and pop", description: "Follow the top of a stack as a value is added and removed.", structure: "stack", values: [3, 5], operations: [{ op: "push", value: 8 }, { op: "pop" }] },
    question: "An empty stack receives A, then B, then C. What does the first pop return?",
    options: ["A", "B", "C"],
    answer: 2,
    rationale: "C was pushed last and is on top. A stack removes the top item first.",
  },
  {
    title: "Linear Search",
    explanation: "Start at the first item and compare items one by one. Stop when you find the target or reach the end. Linear search works on unsorted input and may inspect every item.",
    plan: { version: 1, type: "algorithm", title: "Find 4 in an unsorted list", description: "Follow the comparisons from left to right.", algorithm: "linear", values: [7, 2, 4, 9], target: 4 },
    question: "Searching [8, 1, 3, 6] from left to right for 6, how many comparisons are needed?",
    options: ["One", "Three", "Four"],
    answer: 2,
    rationale: "6 is the fourth item. The search compares each earlier item and then compares 6.",
  },
];
