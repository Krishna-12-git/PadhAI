import { illustrativeWalkthrough, WALKTHROUGH_MAX_BYTES, type EducationalWalkthrough } from "@/lib/visualizations/walkthrough";

export const asksForWalkthrough = (message?: string) =>
  /\b(?:dry[\s-]*run|walk[\s-]*through|walkthrough|step by step trace)\b|ड्राई\s*रन/iu.test(message ?? "");

export const WALKTHROUGH_INSTRUCTION = `
The learner requested an educational dry run. This is a conceptual explanation. No program ran.
If learnerCode is provided for this turn, use that exact source in discussion. For a solution use
the exact source_code you return. Do not return another source in walkthrough_steps. When
there is no source and the example is binary or linear search, supply the existing algorithm visualization
plan with inputs and the target so the app can demonstrate a reference implementation. Use sorted inputs only for binary search.
For a code walkthrough put a JSON array serialized as a string in walkthrough_steps or use null
when unsupported. Each step is {line,explanation,variables?,call?,returns?,condition?,iteration?,structure?,output?}.
line is the one-based line number in the exact source (do not refer to a blank line). variables is a
snapshot of at most 8 {name,value} pairs in scope (value is a scalar or null).
Only put call on the step entering that function. Never repeat call on a loop or an ordinary line in
the same invocation. returns:true pops the last call after displaying that step. If the example starts
inside a function, put its call on the first step. Include a call before every return, and finish all
calls in a worked solution. For example with lines 1 "def f():" and 2 "    return 1":
[{"line":1,"explanation":"Enter f.","call":"f()"},{"line":2,"explanation":"Return one.","returns":true,"output":"1"}].
For top-level code without calls, omit both call and returns; put output on the final worked step.
condition contains expression (short text)
and result (boolean). iteration starts at 1. structure may be a static visualization plan: array,
list, linear, tree or graph with action static, or dp with initial cells and updates:[]. Never include
markup. output is short conceptual output, only for worked solutions. Use at most 26 steps, or at most
3 preliminary observations in discussion (only the prefix is displayed). Never include a final answer, final state, or return in
discussion. Keep explanations short, localize prose, and make the textual response useful on its own.`;

export function parseWalkthrough(value: unknown, source: string, playback: EducationalWalkthrough["playback"], secret: string, language?: EducationalWalkthrough["language"]) {
  if (typeof value !== "string" || new TextEncoder().encode(value).length > WALKTHROUGH_MAX_BYTES ||
      (secret && (value.includes(secret) || source.includes(secret)))) return;
  try {
    return illustrativeWalkthrough(JSON.parse(value, (_key, item: unknown) =>
      typeof item === "string" && secret ? item.split(secret).join("[REDACTED]") : item
    ), source, playback, language);
  } catch {
    return undefined;
  }
}
