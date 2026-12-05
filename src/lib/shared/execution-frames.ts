export type ExecutionLanguageId = "c" | "cpp" | "java" | "python" | "javascript";

export type ExecutionAction =
  | "call"
  | "init"
  | "while"
  | "mid"
  | "eq"
  | "returnFound"
  | "lt"
  | "updateLow"
  | "updateHigh";

export interface CodeLine {
  lineNumber: number;
  code: string;
}

export interface ExecutionLanguageSpec {
  id: ExecutionLanguageId;
  label: string;
  shortLabel: string;
  filename: string;
  lines: CodeLine[];
  lineMap: Record<ExecutionAction, number>;
}

export interface ExecutionFrame {
  step: number;
  action: ExecutionAction;
  title: string;
  explanation: string;
  comparison: string;
  low: number | null;
  high: number | null;
  mid: number | null;
  inspectedValue: number | null;
  comparisonsCount: number;
  foundIndex: number | null;
  changedVars: string[];
}

export const EXECUTION_LANGUAGE_ORDER: ExecutionLanguageId[] = [
  "python",
  "javascript",
  "java",
  "cpp",
  "c",
];

export const EXECUTION_LANGUAGES: Record<
  ExecutionLanguageId,
  ExecutionLanguageSpec
> = {
  c: {
    id: "c",
    label: "C",
    shortLabel: "C",
    filename: "binary_search.c",
    lines: [
      { lineNumber: 1, code: "int binarySearch(int arr[], int n, int target) {" },
      { lineNumber: 2, code: "    int low = 0, high = n - 1;" },
      { lineNumber: 3, code: "    while (low <= high) {" },
      { lineNumber: 4, code: "        int mid = low + (high - low) / 2;" },
      { lineNumber: 5, code: "        if (arr[mid] == target)" },
      { lineNumber: 6, code: "            return mid;" },
      { lineNumber: 7, code: "        else if (arr[mid] < target)" },
      { lineNumber: 8, code: "            low = mid + 1;" },
      { lineNumber: 9, code: "        else" },
      { lineNumber: 10, code: "            high = mid - 1;" },
      { lineNumber: 11, code: "    }" },
      { lineNumber: 12, code: "    return -1;" },
      { lineNumber: 13, code: "}" },
    ],
    lineMap: {
      call: 1,
      init: 2,
      while: 3,
      mid: 4,
      eq: 5,
      returnFound: 6,
      lt: 7,
      updateLow: 8,
      updateHigh: 10,
    },
  },
  cpp: {
    id: "cpp",
    label: "C++",
    shortLabel: "C++",
    filename: "binary_search.cpp",
    lines: [
      {
        lineNumber: 1,
        code: "int binarySearch(const vector<int>& arr, int target) {",
      },
      {
        lineNumber: 2,
        code: "    int low = 0, high = static_cast<int>(arr.size()) - 1;",
      },
      { lineNumber: 3, code: "    while (low <= high) {" },
      { lineNumber: 4, code: "        int mid = low + (high - low) / 2;" },
      { lineNumber: 5, code: "        if (arr[mid] == target)" },
      { lineNumber: 6, code: "            return mid;" },
      { lineNumber: 7, code: "        else if (arr[mid] < target)" },
      { lineNumber: 8, code: "            low = mid + 1;" },
      { lineNumber: 9, code: "        else" },
      { lineNumber: 10, code: "            high = mid - 1;" },
      { lineNumber: 11, code: "    }" },
      { lineNumber: 12, code: "    return -1;" },
      { lineNumber: 13, code: "}" },
    ],
    lineMap: {
      call: 1,
      init: 2,
      while: 3,
      mid: 4,
      eq: 5,
      returnFound: 6,
      lt: 7,
      updateLow: 8,
      updateHigh: 10,
    },
  },
  java: {
    id: "java",
    label: "Java",
    shortLabel: "Java",
    filename: "BinarySearch.java",
    lines: [
      {
        lineNumber: 1,
        code: "public static int binarySearch(int[] arr, int target) {",
      },
      { lineNumber: 2, code: "    int low = 0, high = arr.length - 1;" },
      { lineNumber: 3, code: "    while (low <= high) {" },
      { lineNumber: 4, code: "        int mid = low + (high - low) / 2;" },
      { lineNumber: 5, code: "        if (arr[mid] == target) {" },
      { lineNumber: 6, code: "            return mid;" },
      { lineNumber: 7, code: "        } else if (arr[mid] < target) {" },
      { lineNumber: 8, code: "            low = mid + 1;" },
      { lineNumber: 9, code: "        } else {" },
      { lineNumber: 10, code: "            high = mid - 1;" },
      { lineNumber: 11, code: "        }" },
      { lineNumber: 12, code: "    }" },
      { lineNumber: 13, code: "    return -1;" },
      { lineNumber: 14, code: "}" },
    ],
    lineMap: {
      call: 1,
      init: 2,
      while: 3,
      mid: 4,
      eq: 5,
      returnFound: 6,
      lt: 7,
      updateLow: 8,
      updateHigh: 10,
    },
  },
  python: {
    id: "python",
    label: "Python",
    shortLabel: "Py",
    filename: "binary_search.py",
    lines: [
      { lineNumber: 1, code: "def binary_search(arr, target):" },
      { lineNumber: 2, code: "    low, high = 0, len(arr) - 1" },
      { lineNumber: 3, code: "    while low <= high:" },
      { lineNumber: 4, code: "        mid = (low + high) // 2" },
      { lineNumber: 5, code: "        if arr[mid] == target:" },
      { lineNumber: 6, code: "            return mid" },
      { lineNumber: 7, code: "        elif arr[mid] < target:" },
      { lineNumber: 8, code: "            low = mid + 1" },
      { lineNumber: 9, code: "        else:" },
      { lineNumber: 10, code: "            high = mid - 1" },
      { lineNumber: 11, code: "    return -1" },
    ],
    lineMap: {
      call: 1,
      init: 2,
      while: 3,
      mid: 4,
      eq: 5,
      returnFound: 6,
      lt: 7,
      updateLow: 8,
      updateHigh: 10,
    },
  },
  javascript: {
    id: "javascript",
    label: "JavaScript",
    shortLabel: "JS",
    filename: "binarySearch.js",
    lines: [
      { lineNumber: 1, code: "function binarySearch(arr, target) {" },
      { lineNumber: 2, code: "    let low = 0, high = arr.length - 1;" },
      { lineNumber: 3, code: "    while (low <= high) {" },
      { lineNumber: 4, code: "        const mid = Math.floor((low + high) / 2);" },
      { lineNumber: 5, code: "        if (arr[mid] === target) {" },
      { lineNumber: 6, code: "            return mid;" },
      { lineNumber: 7, code: "        } else if (arr[mid] < target) {" },
      { lineNumber: 8, code: "            low = mid + 1;" },
      { lineNumber: 9, code: "        } else {" },
      { lineNumber: 10, code: "            high = mid - 1;" },
      { lineNumber: 11, code: "        }" },
      { lineNumber: 12, code: "    }" },
      { lineNumber: 13, code: "    return -1;" },
      { lineNumber: 14, code: "}" },
    ],
    lineMap: {
      call: 1,
      init: 2,
      while: 3,
      mid: 4,
      eq: 5,
      returnFound: 6,
      lt: 7,
      updateLow: 8,
      updateHigh: 10,
    },
  },
};

export function getActiveLineForLanguage(
  language: ExecutionLanguageId,
  frame: ExecutionFrame
): number {
  return EXECUTION_LANGUAGES[language].lineMap[frame.action];
}

export const BINARY_SEARCH_EXECUTION_FRAMES: ExecutionFrame[] = [
  {
    step: 0,
    action: "call",
    title: "Call binarySearch(arr, 31)",
    explanation:
      "Enter binary search with sorted array [3, 8, 12, 17, 23, 31, 38, 42, 56] and target = 31.",
    comparison: "Preparing initial search bounds.",
    low: null,
    high: null,
    mid: null,
    inspectedValue: null,
    comparisonsCount: 0,
    foundIndex: null,
    changedVars: [],
  },
  {
    step: 1,
    action: "init",
    title: "Initialize bounds",
    explanation:
      "Set low = 0 and high = 8 (last index) so the entire sorted array is active.",
    comparison: "Active window covers indices 0 through 8.",
    low: 0,
    high: 8,
    mid: null,
    inspectedValue: null,
    comparisonsCount: 0,
    foundIndex: null,
    changedVars: ["low", "high"],
  },
  {
    step: 2,
    action: "while",
    title: "Iteration 1 · Loop condition",
    explanation: "Check while low <= high: 0 <= 8 is true, so enter the loop.",
    comparison: "0 <= 8 → true",
    low: 0,
    high: 8,
    mid: null,
    inspectedValue: null,
    comparisonsCount: 0,
    foundIndex: null,
    changedVars: [],
  },
  {
    step: 3,
    action: "mid",
    title: "Iteration 1 · Compute midpoint",
    explanation:
      "Compute mid = floor((0 + 8) / 2) = 4. The middle element is arr[4] = 23.",
    comparison: "mid = floor((0 + 8) / 2) = 4 (value = 23)",
    low: 0,
    high: 8,
    mid: 4,
    inspectedValue: 23,
    comparisonsCount: 1,
    foundIndex: null,
    changedVars: ["mid", "arr[mid]"],
  },
  {
    step: 4,
    action: "eq",
    title: "Iteration 1 · Equality check",
    explanation: "Test arr[4] == 31: 23 == 31 is false.",
    comparison: "23 == 31 → false",
    low: 0,
    high: 8,
    mid: 4,
    inspectedValue: 23,
    comparisonsCount: 1,
    foundIndex: null,
    changedVars: [],
  },
  {
    step: 5,
    action: "lt",
    title: "Iteration 1 · Less-than check",
    explanation:
      "Test arr[4] < 31: 23 < 31 is true, so target 31 must lie to the right of index 4.",
    comparison: "23 < 31 → true",
    low: 0,
    high: 8,
    mid: 4,
    inspectedValue: 23,
    comparisonsCount: 1,
    foundIndex: null,
    changedVars: [],
  },
  {
    step: 6,
    action: "updateLow",
    title: "Iteration 1 · Update low = mid + 1",
    explanation:
      "Move low = 4 + 1 = 5. Indices 0..4 are eliminated because all values ≤ 23 are too small.",
    comparison: "Eliminated [0..4]; active window narrows to [5..8].",
    low: 5,
    high: 8,
    mid: null,
    inspectedValue: null,
    comparisonsCount: 1,
    foundIndex: null,
    changedVars: ["low"],
  },
  {
    step: 7,
    action: "while",
    title: "Iteration 2 · Loop condition",
    explanation: "Check while low <= high: 5 <= 8 is true, continue searching.",
    comparison: "5 <= 8 → true",
    low: 5,
    high: 8,
    mid: null,
    inspectedValue: null,
    comparisonsCount: 1,
    foundIndex: null,
    changedVars: [],
  },
  {
    step: 8,
    action: "mid",
    title: "Iteration 2 · Compute midpoint",
    explanation:
      "Compute mid = floor((5 + 8) / 2) = 6. The middle element is arr[6] = 38.",
    comparison: "mid = floor((5 + 8) / 2) = 6 (value = 38)",
    low: 5,
    high: 8,
    mid: 6,
    inspectedValue: 38,
    comparisonsCount: 2,
    foundIndex: null,
    changedVars: ["mid", "arr[mid]"],
  },
  {
    step: 9,
    action: "eq",
    title: "Iteration 2 · Equality check",
    explanation: "Test arr[6] == 31: 38 == 31 is false.",
    comparison: "38 == 31 → false",
    low: 5,
    high: 8,
    mid: 6,
    inspectedValue: 38,
    comparisonsCount: 2,
    foundIndex: null,
    changedVars: [],
  },
  {
    step: 10,
    action: "lt",
    title: "Iteration 2 · Less-than check",
    explanation:
      "Test arr[6] < 31: 38 < 31 is false, so fall through to the else branch.",
    comparison: "38 < 31 → false (38 > 31)",
    low: 5,
    high: 8,
    mid: 6,
    inspectedValue: 38,
    comparisonsCount: 2,
    foundIndex: null,
    changedVars: [],
  },
  {
    step: 11,
    action: "updateHigh",
    title: "Iteration 2 · Update high = mid - 1",
    explanation:
      "Move high = 6 - 1 = 5. Indices 6..8 are eliminated because all values ≥ 38 are too large.",
    comparison: "Eliminated [6..8]; active window narrows to [5..5].",
    low: 5,
    high: 5,
    mid: null,
    inspectedValue: null,
    comparisonsCount: 2,
    foundIndex: null,
    changedVars: ["high"],
  },
  {
    step: 12,
    action: "while",
    title: "Iteration 3 · Loop condition",
    explanation:
      "Check while low <= high: 5 <= 5 is true, one candidate remains.",
    comparison: "5 <= 5 → true",
    low: 5,
    high: 5,
    mid: null,
    inspectedValue: null,
    comparisonsCount: 2,
    foundIndex: null,
    changedVars: [],
  },
  {
    step: 13,
    action: "mid",
    title: "Iteration 3 · Compute midpoint",
    explanation:
      "Compute mid = floor((5 + 5) / 2) = 5. The middle element is arr[5] = 31.",
    comparison: "mid = floor((5 + 5) / 2) = 5 (value = 31)",
    low: 5,
    high: 5,
    mid: 5,
    inspectedValue: 31,
    comparisonsCount: 3,
    foundIndex: null,
    changedVars: ["mid", "arr[mid]"],
  },
  {
    step: 14,
    action: "eq",
    title: "Iteration 3 · Equality check",
    explanation: "Test arr[5] == 31: 31 == 31 is true! Target found.",
    comparison: "31 == 31 → true!",
    low: 5,
    high: 5,
    mid: 5,
    inspectedValue: 31,
    comparisonsCount: 3,
    foundIndex: 5,
    changedVars: [],
  },
  {
    step: 15,
    action: "returnFound",
    title: "Return index 5",
    explanation:
      "Return mid = 5. Target 31 was located after inspecting 3 middle elements (23, 38, 31).",
    comparison: "Return 5 (3 inspections in O(log n) time)",
    low: 5,
    high: 5,
    mid: 5,
    inspectedValue: 31,
    comparisonsCount: 3,
    foundIndex: 5,
    changedVars: ["return"],
  },
];
