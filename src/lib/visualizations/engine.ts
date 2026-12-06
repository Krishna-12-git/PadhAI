import { MAX_PLAN_BYTES, MAX_STEPS, VisualizationPlanSchema, type Value, type Visualization, type VisualizationPlan } from "./schema";

export interface Item { id: string; value: Value; role?: string }
export interface Edge { from: string; to: string; weight?: number; direction?: "forward" | "backward"; side?: "left" | "right"; highlighted?: boolean }
interface Frame {
  items: Item[];
  edges?: Edge[];
  active?: string[];
  visited?: string[];
  range?: [number, number];
  sorted?: string[];
  frontier?: string[];
  operation: keyof typeof captions;
  data?: string;
}

type Plan<T extends VisualizationPlan["type"]> = Extract<VisualizationPlan, { type: T }>;
const captions = {
  initial: ["Start with this structure.", "इस संरचना से शुरू करें।", "Is structure se shuru karo."],
  visit: ["Visit", "इस पर जाएँ", "Isko visit karo"],
  compare: ["Compare", "तुलना करें", "Compare karo"],
  swap: ["Swap", "अदला-बदली करें", "Swap karo"],
  range: ["Inspect range", "इस सीमा को देखें", "Ye range dekho"],
  found: ["Target found", "लक्ष्य मिल गया", "Target mil gaya"],
  missing: ["Target absent", "लक्ष्य मौजूद नहीं है", "Target nahi mila"],
  sorted: ["Sorting complete", "क्रम पूरा हुआ", "Sorting ho gayi"],
  insert: ["Insert", "जोड़ें", "Add karo"],
  delete: ["Remove", "हटाएँ", "Hatao"],
  reverse: ["Reverse the next link at", "अगली कड़ी उलटें", "Agla link reverse karo"],
  push: ["Push", "स्टैक पर जोड़ें", "Stack par push karo"],
  pop: ["Pop", "स्टैक से निकालें", "Stack se pop karo"],
  enqueue: ["Enqueue", "कतार में जोड़ें", "Queue mein add karo"],
  dequeue: ["Dequeue", "कतार से निकालें", "Queue se nikalo"],
  call: ["Enter call", "कॉल शुरू करें", "Call start karo"],
  return: ["Return from call", "कॉल से लौटें", "Call se return karo"],
  cell: ["Update cell", "सेल अपडेट करें", "Cell update karo"],
} as const;

const item = (value: Value, index: number): Item => ({ id: `i${index}`, value });
const getIds = (items: { id: string }[]) => items.map(({ id }) => id);
const unique = (ids: string[]) => new Set(ids).size === ids.length;
const validIndex = (index: number, length: number) => index < length;
const initial = (items: Item[], edges?: Edge[]): Frame => ({ items: [...items], edges, operation: "initial" });

export function frameCaption(frame: Frame, locale = "en") {
  const label = captions[frame.operation][locale === "hi" ? 1 : locale === "hinglish" ? 2 : 0];
  return frame.data ? `${label}: ${frame.data}` : label;
}

function arrays(plan: Plan<"array">): Frame[] | null {
  const items = plan.values.map(item);
  const frames = [initial(items)];
  for (const change of plan.operations ?? []) {
    if (change.op === "visit") {
      if (!validIndex(change.at, items.length)) return null;
      frames.push({ items: [...items], active: [items[change.at].id], operation: "visit", data: String(change.at) });
    } else if (change.op === "range") {
      if (change.from > change.to || !validIndex(change.to, items.length)) return null;
      frames.push({ items: [...items], range: [change.from, change.to], operation: "range", data: `${change.from}–${change.to}` });
    } else {
      const { a, b } = change;
      if (a === b || !validIndex(Math.max(a, b), items.length)) return null;
      if (change.op === "swap") [items[a], items[b]] = [items[b], items[a]];
      frames.push({ items: [...items], active: [items[a].id, items[b].id], operation: change.op, data: `${a}, ${b}` });
    }
  }
  return frames;
}

function algorithms(plan: Plan<"algorithm">): Frame[] | null {
  const items = plan.values.map(item);
  const frames = [initial(items)];
  const searching = plan.algorithm === "linear" || plan.algorithm === "binary";
  if (!searching && items.length > 6) return null;
  if (searching !== (plan.target !== undefined)) return null;
  if (plan.algorithm === "binary" && plan.values.some((n, i) => i > 0 && n < plan.values[i - 1])) return null;
  const emit = (operation: Frame["operation"], indexes: number[], range?: [number, number], sorted?: string[]) => {
    frames.push({ items: [...items], active: indexes.map((i) => items[i].id), operation, range, sorted, data: indexes.join(", ") });
  };
  if (searching) {
    let low = 0;
    let high = items.length - 1;
    while (low <= high) {
      const at = plan.algorithm === "linear" ? low : Math.floor((low + high) / 2);
      emit("visit", [at], [low, high]);
      if (items[at].value === plan.target) {
        emit("found", [at]);
        return frames;
      }
      if (plan.algorithm === "linear" || Number(items[at].value) < plan.target!) low = at + 1;
      else high = at - 1;
    }
    emit("missing", []);
    return frames;
  }

  const compare = (a: number, b: number, sorted: string[]) => {
    emit("compare", [a, b], undefined, sorted);
    return Number(items[a].value) - Number(items[b].value);
  };
  const swap = (a: number, b: number, sorted: string[]) => {
    [items[a], items[b]] = [items[b], items[a]];
    emit("swap", [a, b], undefined, sorted);
  };
  for (let i = 0; i < items.length - 1; i++) {
    if (plan.algorithm === "bubble") {
      const end = items.length - i - 1;
      const sorted = getIds(items.slice(end + 1));
      for (let j = 0; j < end; j++) if (compare(j, j + 1, sorted) > 0) swap(j, j + 1, sorted);
    } else if (plan.algorithm === "selection") {
      const sorted = getIds(items.slice(0, i));
      let lowest = i;
      for (let j = i + 1; j < items.length; j++) if (compare(lowest, j, sorted) > 0) lowest = j;
      if (lowest !== i) swap(i, lowest, sorted);
    } else {
      // Insertion sort grows the sorted prefix by moving the new item left.
      for (let j = i + 1; j > 0 && compare(j - 1, j, []) > 0; j--) swap(j - 1, j, []);
    }
  }
  emit("sorted", [], undefined, getIds(items));
  return frames;
}

function trees(plan: Plan<"tree">): Frame[] | null {
  const nodes = new Map(plan.nodes.map((node) => [node.id, node]));
  if (nodes.size !== plan.nodes.length || !nodes.has(plan.root)) return null;
  const ordered = new Set<string>();
  const edges: Edge[] = [];
  const preorder: string[] = [], inorder: string[] = [], postorder: string[] = [];
  function walk(id: string, min: number, max: number): boolean {
    const node = nodes.get(id);
    if (!node || ordered.has(id)) return false;
    ordered.add(id);
    const n = node.value;
    if (plan.ordering === "bst" && (typeof n !== "number" || n <= min || n >= max)) return false;
    preorder.push(id);
    if (node.left) {
      edges.push({ from: id, to: node.left, side: "left" });
      if (!walk(node.left, min, typeof n === "number" ? n : max)) return false;
    }
    inorder.push(id);
    if (node.right) {
      edges.push({ from: id, to: node.right, side: "right" });
      if (!walk(node.right, typeof n === "number" ? n : min, max)) return false;
    }
    postorder.push(id);
    return true;
  }
  if (!walk(plan.root, -Infinity, Infinity) || ordered.size !== nodes.size) return null;
  const items = plan.nodes.map(({ id, value }) => ({ id, value, role: id === plan.root ? "root" : undefined }));
  const frames = [initial(items, edges)];
  const requiresTarget = plan.action === "search" || plan.action === "insert";
  if (requiresTarget !== (plan.target !== undefined) || (requiresTarget && plan.ordering !== "bst")) return null;
  if (plan.action === "static") return frames;
  const trail: string[] = [];
  const visit = (id: string) => {
    frames.push({ items, edges, active: [id], visited: [...trail], operation: "visit", data: String(nodes.get(id)?.value) });
    trail.push(id);
  };
  if (requiresTarget) {
    let at = plan.root;
    for (;;) {
      visit(at);
      const node = nodes.get(at)!;
      if (node.value === plan.target) {
        if (plan.action === "insert") return null; // Strict BSTs do not admit equal keys.
        frames.push({ items, edges, active: [at], visited: [...trail], operation: "found", data: String(plan.target) });
        break;
      }
      const child = plan.target! < Number(node.value) ? node.left : node.right;
      if (!child) {
        if (plan.action === "insert") {
          if (nodes.size === 12) return null;
          let id = "inserted";
          while (nodes.has(id)) id += "_";
          frames.push({
            items: [...items, { id, value: plan.target!, role: plan.target! < Number(node.value) ? "left child" : "right child" }],
            edges: [...edges, { from: at, to: id, side: plan.target! < Number(node.value) ? "left" : "right" }], active: [id], visited: [...trail], operation: "insert", data: String(plan.target),
          });
        } else frames.push({ items, edges, visited: [...trail], operation: "missing" });
        break;
      }
      at = child;
    }
  } else if (plan.action === "levelorder") {
    const queue = [plan.root];
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i];
      visit(at);
      const { left, right } = nodes.get(at)!;
      if (left) queue.push(left);
      if (right) queue.push(right);
    }
  } else {
    ({ preorder, inorder, postorder })[plan.action as "preorder" | "inorder" | "postorder"].forEach(visit);
  }
  return frames;
}

function graphs(plan: Plan<"graph">): Frame[] | null {
  const ids = new Set(getIds(plan.nodes));
  if (ids.size !== plan.nodes.length || (plan.action !== "static" && (!plan.start || !ids.has(plan.start))) ||
      (plan.action === "static" && plan.start !== undefined)) return null;
  const seen = new Set<string>();
  const adjacency = new Map(Array.from(ids, (id) => [id, [] as string[]]));
  const edges: Edge[] = [];
  for (const [from, to, weight] of plan.edges) {
    const key = (plan.directed ? [from, to] : [from, to].sort()).join(":");
    if (from === to || !ids.has(from) || !ids.has(to) || seen.has(key)) return null;
    seen.add(key);
    adjacency.get(from)!.push(to);
    if (!plan.directed) adjacency.get(to)!.push(from);
    edges.push({ from, to, weight, direction: plan.directed ? "forward" : undefined });
  }
  const frames = [initial(plan.nodes, edges)];
  if (!plan.start) return frames;
  const visited = new Set<string>();
  const discovered = new Set([plan.start]);
  const work: { id: string; parent?: string }[] = [{ id: plan.start }];
  const path: Edge[] = [];
  while (work.length) {
    const { id, parent } = (plan.action === "bfs" ? work.shift() : work.pop())!;
    if (visited.has(id)) continue;
    if (parent) path.push({ from: parent, to: id });
    const trail = [...visited];
    visited.add(id);
    const neighbors = adjacency.get(id)!;
    if (plan.action === "bfs") {
      for (const neighbor of neighbors) {
        if (discovered.has(neighbor)) continue;
        discovered.add(neighbor);
        work.push({ id: neighbor, parent: id });
      }
    } else {
      work.push(...[...neighbors].reverse().filter((neighbor) => !visited.has(neighbor))
        .map((neighbor) => ({ id: neighbor, parent: id })));
    }
    frames.push({ items: plan.nodes, edges: edges.map((edge) => ({
      ...edge, highlighted: path.some((p) => (p.from === edge.from && p.to === edge.to) ||
        (!plan.directed && p.to === edge.from && p.from === edge.to)),
    })), active: [id], visited: trail, operation: "visit", data: id,
      frontier: plan.action === "bfs" ? work.map(({ id }) => id) : undefined });

  }
  return frames;
}

function lists(plan: Plan<"list">): Frame[] | null {
  let list = [...plan.nodes];
  const used = new Set(getIds(list));
  if (used.size !== list.length) return null;
  const frames: Frame[] = [];
  const show = (operation: Frame["operation"], active: string[] = [], split = 0, data?: string) => {
    const chains = split > 0 && split < list.length ? [list.slice(0, split), list.slice(split)] : [list];
    const edges: Edge[] = [];
    const items = chains.flatMap((chain, part) => {
      for (let i = 1; i < chain.length; i++) {
        edges.push({ from: chain[i - 1].id, to: chain[i].id, direction: "forward" });
        if (plan.doubly) edges.push({ from: chain[i].id, to: chain[i - 1].id, direction: "backward" });
      }
      return chain.map((node, i) => {
        const head = i === 0;
        const tail = i === chain.length - 1;
        const marker = head ? (part ? "remaining head" : "head") : undefined;
        const tailMarker = tail ? "tail · next = null" : undefined;
        const previous = head && plan.doubly ? "prev = null" : undefined;
        return { ...node, role: [marker, tailMarker, previous].filter(Boolean).join(" · ") };
      });
    });
    frames.push({ items, edges, active, operation, data });
  };
  show("initial");
  for (const step of plan.operations ?? []) {
    if (step.op === "insert") {
      if (step.at > list.length || list.length >= 12 || used.has(step.id)) return null;
      used.add(step.id);
      list.splice(step.at, 0, { id: step.id, value: step.value });
      show("insert", [step.id], 0, String(step.value));
    } else if (step.op === "delete") {
      if (!validIndex(step.at, list.length)) return null;
      const [removed] = list.splice(step.at, 1);
      show("delete", [], 0, String(removed.value));
    } else if (step.op === "walk") {
      for (const node of list) show("visit", [node.id], 0, String(node.value));
    } else {
      const original = [...list];
      for (let count = 1; count <= original.length; count++) {
        const node = original[count - 1];
        list = [...original.slice(0, count).reverse(), ...original.slice(count)];
        show("reverse", [node.id], count, String(node.value));
      }
    }
    if (frames.length > MAX_STEPS) return null;
  }
  return frames;
}

function linear(plan: Plan<"linear">): Frame[] | null {
  const items = plan.values.map(item);
  const stack = plan.structure === "stack";
  const frame = (operation: Frame["operation"], active: string[] = [], data?: string): Frame => ({
    items: items.map((entry, index) => ({
      ...entry, role: stack ? (index === items.length - 1 ? "top" : undefined)
        : [index === 0 && "front", index === items.length - 1 && "rear"].filter(Boolean).join(" · "),
    })),
    operation, active, data,
  });
  const frames = [frame("initial")];
  let sequence = items.length;
  for (const step of plan.operations ?? []) {
    if (stack !== (step.op === "push" || step.op === "pop")) return null;
    if (step.op === "push" || step.op === "enqueue") {
      if (items.length >= 16) return null;
      const next = item(step.value, sequence++);
      items.push(next);
      frames.push(frame(step.op, [next.id], String(next.value)));
    } else {
      const removed = stack ? items.pop() : items.shift();
      if (!removed) return null;
      frames.push(frame(step.op, [], String(removed.value)));
    }
  }
  return frames;
}

function recursion(plan: Plan<"recursion">): Frame[] | null {
  const root = plan.calls[0];
  if (root.parent || !unique(getIds(plan.calls))) return null;
  const children = new Map<string, typeof plan.calls>();
  const seen = new Set([root.id]);
  for (const call of plan.calls.slice(1)) {
    if (!call.parent || !seen.has(call.parent)) return null;
    seen.add(call.id);
    children.set(call.parent, [...(children.get(call.parent) ?? []), call]);
  }
  const items: Item[] = [];
  const edges: Edge[] = [];
  const done: string[] = [];
  const frames = [initial([{ id: root.id, value: root.call }])];
  function walk(call: typeof root) {
    items.push({ id: call.id, value: call.call });
    if (call.parent) edges.push({ from: call.parent, to: call.id, direction: "forward" });
    frames.push({ items: [...items], edges: [...edges], active: [call.id], visited: [...done], operation: "call", data: call.call });
    for (const child of children.get(call.id) ?? []) walk(child);
    done.push(call.id);
    if (call.result !== undefined) {
      const entry = items.findIndex((item) => item.id === call.id);
      items[entry] = { ...items[entry], role: `↩ ${call.result}` };
    }
    frames.push({ items: [...items], edges: [...edges], active: [call.id], visited: [...done], operation: "return", data: call.call });
  }
  walk(root);
  return frames;
}

function dp(plan: Plan<"dp">): Frame[] | null {
  if (plan.rows * plan.cols > 32) return null;
  const filled = new Map<string, Value>();
  const key = ([row, col]: [number, number]) => `${row},${col}`;
  const inside = ([row, col]: [number, number]) => row < plan.rows && col < plan.cols;
  for (const cell of plan.initial ?? []) {
    if (!inside(cell.at) || filled.has(key(cell.at))) return null;
    filled.set(key(cell.at), cell.value);
  }
  const cells = () => Array.from(filled, ([id, value]) => ({ id, value }));
  const frames = [initial(cells())];
  for (const update of plan.updates) {
    const at = key(update.at);
    const from = update.from.map(key);
    if (!inside(update.at) || !unique(from) || from.includes(at) || from.some((id) => !filled.has(id))) return null;
    filled.set(at, update.value);
    frames.push({ items: cells(), active: [at], visited: from, operation: "cell", data: `[${at}] ← ${update.value}` });
  }
  return frames;
}

export function buildFrames({ plan, playback }: Visualization): Frame[] | null {
  let frames: Frame[] | null;
  switch (plan.type) {
    case "array": frames = arrays(plan); break;
    case "algorithm": frames = algorithms(plan); break;
    case "tree": frames = trees(plan); break;
    case "graph": frames = graphs(plan); break;
    case "list": frames = lists(plan); break;
    case "linear": frames = linear(plan); break;
    case "recursion": frames = recursion(plan); break;
    case "dp": frames = dp(plan); break;
  }
  if (!frames || frames.length > MAX_STEPS) return null;
  if (playback === "worked" || frames.length === 1) return frames;
  // Guided playback is a prefix and cannot include the generated terminal state.
  const manuallyBounded = plan.type === "array" || plan.type === "linear" || plan.type === "dp";
  let end = Math.min(4, frames.length - (manuallyBounded ? 0 : 1));
  if (plan.type === "list" && plan.operations?.some(({ op }) => op === "reverse")) end = Math.min(end, 2);
  if (plan.type === "algorithm") {
    end = Math.min(2, end);
    // A successful visit or the last swap can show the answer before the terminal caption.
    const firstAnswer = (plan.algorithm === "binary" || plan.algorithm === "linear")
      ? frames.findIndex((frame) => frame.operation === "visit" && frame.items.some((item) =>
        frame.active?.includes(item.id) && item.value === plan.target))
      : frames.findIndex((frame, index) => index > 0 &&
        frame.items.every((item, i, items) => i === 0 || Number(items[i - 1].value) <= Number(item.value)));
    if (firstAnswer > 0) end = Math.min(end, firstAnswer);
  }
  if (plan.type === "tree" && plan.action === "search") {
    const terminal = frames.findIndex((frame) => frame.operation === "found");
    if (terminal > 1) end = Math.min(end, terminal - 1);
  }
  return frames.slice(0, Math.max(1, end));
}

export function validateVisualization(value: unknown, playback: Visualization["playback"]): Visualization | undefined {
  const parsed = VisualizationPlanSchema.safeParse(value);
  if (!parsed.success || new TextEncoder().encode(JSON.stringify(parsed.data)).length > MAX_PLAN_BYTES) return undefined;
  const visualization = { plan: parsed.data, playback };
  return buildFrames(visualization) ? visualization : undefined;
}

// Position by stable order in each layer, independent of the current highlights.
export function layeredPositions(items: Item[], edges: Edge[]) {
  const children = new Map(items.map(({ id }) => [id, [] as Edge[]]));
  const incoming = new Set<string>();
  for (const edge of edges) {
    children.get(edge.from)?.push(edge);
    incoming.add(edge.to);
  }
  const root = items.find(({ id }) => !incoming.has(id));
  const levels: string[][] = [];
  const seen = new Set<string>();
  function walk(id: string, level: number) {
    if (seen.has(id)) return;
    seen.add(id);
    (levels[level] ??= []).push(id);
    for (const child of children.get(id) ?? []) walk(child.to, level + 1);
  }
  if (root) walk(root.id, 0);
  const width = Math.max(360, ...levels.map((row) => row.length * 118 + 28));
  const height = Math.max(120, levels.length * 84 + 20);
  const points = new Map<string, { x: number; y: number }>();
  levels.forEach((ids, y) => ids.forEach((id, i) => {
    points.set(id, { x: width * (i + 1) / (ids.length + 1), y: 48 + y * 84 });
  }));
  return { points, width, height };
}
