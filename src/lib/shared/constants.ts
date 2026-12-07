export const APP_NAME = "PadhAI";

export const APP_TAGLINE = "Learn differently. Think independently.";

export const APP_DESCRIPTION =
  "An adaptive AI tutor that guides your thinking, speaks your language, and turns complex concepts into meaningful understanding.";

export const APP_ROUTES = {
  home: "/",
  workspace: "/workspace",
} as const;

export const API_ROUTES = {
  health: "/api/health",
  tutor: "/api/tutor",
  codingTutor: "/api/tutor/v2",
} as const;

export const MAX_TURNS = 3;
export const MAX_HINTS = 2;

export const BINARY_SEARCH_SPEC = {
  topic: "Binary Search",
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56] as const,
  target: 31,
  initialLow: 0,
  initialHigh: 8,
} as const;

export const BINARY_SEARCH_LESSON = {
  title: BINARY_SEARCH_SPEC.topic,
  conceptRules: [
    "Precondition: the input array must be sorted in ascending order and uses zero-based indexing (0 to n - 1).",
    `Initialize low = ${BINARY_SEARCH_SPEC.initialLow} and high = ${BINARY_SEARCH_SPEC.initialHigh}, and loop while low <= high.`,
    "Compute the middle index with floor division: mid = floor((low + high) / 2).",
    "If array[mid] == target, the element is found; if smaller, set low = mid + 1; if larger, set high = mid - 1.",
    "If low exceeds high, the target is absent. Time complexity is O(log n) with O(1) iterative auxiliary space.",
  ],
  array: BINARY_SEARCH_SPEC.array,
  target: BINARY_SEARCH_SPEC.target,
  initialLow: BINARY_SEARCH_SPEC.initialLow,
  initialHigh: BINARY_SEARCH_SPEC.initialHigh,
  practiceQuestion: `Trace Binary Search to find target ${BINARY_SEARCH_SPEC.target} in the sorted array below. State each step's low, high, mid = floor((low + high) / 2), the inspected value, how bounds update, the final index, and total middle elements inspected.`,
} as const;
