export const APP_NAME = "PadhAI";

export const APP_TAGLINE = "Learn differently. Think independently.";

export const APP_DESCRIPTION =
  "An adaptive AI tutor that guides your thinking, speaks your language, and turns complex concepts into meaningful understanding.";

export const APP_SUBTITLE = APP_TAGLINE;

export const APP_ROUTES = {
  home: "/",
  workspace: "/workspace",
} as const;

export const API_ROUTES = {
  health: "/api/health",
  tutor: "/api/tutor",
} as const;

export const MAX_TURNS = 3;
export const MAX_HINTS = 2;

export const BINARY_SEARCH_LESSON = {
  title: "Binary Search",
  companionLabel: "Learning Lab",
  difficulty: "Intermediate",
  duration: "~5 min",
  objective:
    "Trace zero-indexed bounds, midpoint selection, and loop termination to locate a target value in logarithmic time.",
  shortIntro:
    "You will step through how Binary Search halves a sorted search space on every comparison rather than scanning linearly.",
  conceptRules: [
    "Precondition: the input array must be sorted in ascending order and uses zero-based indexing (0 to n - 1).",
    "Initialize low = 0 and high = 8, and loop while low <= high.",
    "Compute the middle index with floor division: mid = floor((low + high) / 2).",
    "If array[mid] == target, the element is found; if smaller, set low = mid + 1; if larger, set high = mid - 1.",
    "If low exceeds high, the target is absent. Time complexity is O(log n) with O(1) iterative auxiliary space.",
  ],
  timeComplexity: "O(log n)",
  spaceComplexity: "O(1) auxiliary",
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56] as const,
  target: 31,
  initialLow: 0,
  initialHigh: 8,
  practiceQuestion:
    "Trace Binary Search to find target 31 in the sorted array below. State each step's low, high, mid = floor((low + high) / 2), the inspected value, how bounds update, the final index, and total middle elements inspected.",
  referenceSolutionSteps: [
    "Iteration 1: low = 0, high = 8 → mid = floor((0 + 8) / 2) = 4 → array[4] = 23 (< 31) → update low = 5",
    "Iteration 2: low = 5, high = 8 → mid = floor((5 + 8) / 2) = 6 → array[6] = 38 (> 31) → update high = 5",
    "Iteration 3: low = 5, high = 5 → mid = floor((5 + 5) / 2) = 5 → array[5] = 31 (== 31) → found at index 5 (3 inspections)",
  ] as const,
  replayFrames: [
    {
      label: "Iteration 1",
      low: 0,
      high: 8,
      mid: 4,
      found: false,
      note: "mid = 4 (value 23 < 31) → eliminate left half, update low = 5",
    },
    {
      label: "Iteration 2",
      low: 5,
      high: 8,
      mid: 6,
      found: false,
      note: "mid = 6 (value 38 > 31) → eliminate right half, update high = 5",
    },
    {
      label: "Iteration 3",
      low: 5,
      high: 5,
      mid: 5,
      found: true,
      note: "mid = 5 (value 31 == 31) → target found at index 5 (3 inspections)",
    },
  ] as const,
} as const;
