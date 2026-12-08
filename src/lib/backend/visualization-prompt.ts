import { MAX_PLAN_BYTES } from "@/lib/visualizations/schema";
import { validateVisualization } from "@/lib/visualizations/engine";

export const VISUALIZATION_PLAN_FIELDS = `Common keys in every plan: version:1, type, title, description, locale
("en", "hi", "hinglish"). Add only the following keys for the chosen type:
- array: values (1–16 numbers or short strings), optional operations [{op:"visit",at:0},
  {op:"compare"|"swap",a:0,b:1}, {op:"range",from:0,to:2}]. Indices are zero-based.
- algorithm: numeric values (max 6 for sorting, 12 for searching), algorithm
  "bubble"|"selection"|"insertion"|"linear"|"binary". Only searches require numeric target.
  Binary search requires values already sorted. The app generates all operations.
- tree: root (node id), nodes [{id,value,left?,right?}], ordering "binary"|"bst",
  action "static"|"inorder"|"preorder"|"postorder"|"levelorder"|"search"|"insert".
  BST values are unique numbers. Only search and insert require a numeric target.
- graph: nodes [{id,value}], edges [[from,to]] or [[from,to,weight]], directed boolean,
  action "static"|"bfs"|"dfs"; include start (node id) only for traversals.
- list: nodes [{id,value}] in next-pointer order, doubly boolean, optional operations
  [{op:"walk"|"reverse"}] or [{op:"insert",at,id,value}] or [{op:"delete",at}].
- linear: structure "stack"|"queue", values in push/enqueue order, optional operations
  [{op:"push"|"enqueue",value}] or [{op:"pop"|"dequeue"}]. Do not remove from empty structures.
- recursion: calls [{id,parent?,call,result?}], root first and parents before children.
  The call label can include arguments. Use a short tree of calls.
- dp: rows (1–6), cols (1–8), at most 32 cells. Optional initial [{at:[row,col],value}],
  updates [{at:[row,col],from:[[row,col]],value}]. List only already computed dependencies.`;

export const VISUALIZATION_INSTRUCTION = `
When the learner explicitly requests a diagram, animation or interactive hint for a supported
concept, provide a plan alongside your text. Put one compact JSON object serialized as a string
in visualization_plan. Use null only when a diagram is irrelevant or unsupported. Keep tutor text
independently useful. Do not say you have shown a diagram unless you supply the field. Do not include markup, code in
labels, coordinates for drawing, or rendering instructions. Use the learner's exact example where
appropriate. If they did not provide an example, invent a small relevant example. Localize the
title and description. ${VISUALIZATION_PLAN_FIELDS}
Example of serialized plan contents for a binary search exercise, before escaping it as a JSON string:
{"version":1,"type":"algorithm","title":"Binary search","description":"Inspect the middle item.","algorithm":"binary","values":[1,5,9],"target":9}
A guided algorithm only displays an initial operation. Give the real input and target in the plan,
even in Discussion Mode, without narrating a later step in feedback. For a linked-list reversal
use a single {"op":"reverse"} in operations. The app derives pointer changes. The first reversal
step at the head sets head.next to null; the second is where the former second node links to the head.
In Solution Mode include a complete plan for supported topics when the preceding learner asked for a visualization.
Use at most 12 graph, list, tree or recursion nodes. Stable ids use letters, numbers, underscores
or hyphens. In Discussion Mode, never provide a diagram of a complete worked answer for the
learner's active exercise. Demonstrate the next reasoning step or a separate conceptual example.
Do not reveal an exercise's final configuration through titles, node labels, tables or descriptions.
The Get Solution action may include a full diagram. Never describe diagrams as real execution traces.`;

export function parseVisualization(value: unknown, discussion: boolean, secret: string, language?: "English" | "Hindi" | "Hinglish") {
  if (typeof value !== "string" || value.length > MAX_PLAN_BYTES ||
      new TextEncoder().encode(value).length > MAX_PLAN_BYTES || (secret && value.includes(secret))) return undefined;
  try {
    const plan = JSON.parse(value, (_key, item: unknown) =>
      typeof item === "string" && secret ? item.split(secret).join("[REDACTED]") : item
    ) as unknown;
    const diagram = validateVisualization(plan, discussion ? "guided" : "worked");
    if (diagram && language) diagram.plan.locale = { English: "en", Hindi: "hi", Hinglish: "hinglish" }[language] as "en" | "hi" | "hinglish";
    if (!diagram || !discussion) return diagram;
    // Remove manually supplied future values before the guided plan leaves the server.
    const clean = diagram.plan;
    if (clean.type === "recursion") {
      clean.calls = clean.calls.map(({ id, parent, call }) => ({ id, parent, call }));
    } else if (clean.type === "dp") {
      clean.updates = clean.updates.slice(0, Math.min(3, Math.max(0, clean.updates.length - 1)));
    } else if ((clean.type === "linear" || clean.type === "list" || clean.type === "array") && clean.operations) {
      // A single walk/reversal uses a deterministic prefix, without model-supplied final values.
      const generatedWalk = clean.type === "list" && clean.operations.length === 1 &&
        ["walk", "reverse"].includes(clean.operations[0].op);
      if (!generatedWalk) clean.operations = clean.operations.slice(0, Math.min(3, Math.max(0, clean.operations.length - 1)));
    }
    return diagram;
  } catch {
    return undefined;
  }
}
