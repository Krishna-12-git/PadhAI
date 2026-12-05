import type { ExecutionLanguageId } from "./execution-frames";

export type SyntaxTokenKind =
  | "keyword"
  | "type"
  | "builtin"
  | "number"
  | "operator"
  | "plain";

export interface SyntaxToken {
  text: string;
  kind: SyntaxTokenKind;
}

const KEYWORDS_BY_LANG: Record<ExecutionLanguageId, Set<string>> = {
  c: new Set(["while", "if", "else", "return"]),
  cpp: new Set(["while", "if", "else", "return", "const", "static_cast"]),
  java: new Set(["public", "static", "while", "if", "else", "return"]),
  python: new Set(["def", "while", "if", "elif", "else", "return"]),
  javascript: new Set(["function", "let", "const", "while", "if", "else", "return"]),
};

const TYPES_BY_LANG: Record<ExecutionLanguageId, Set<string>> = {
  c: new Set(["int"]),
  cpp: new Set(["int", "vector"]),
  java: new Set(["int"]),
  python: new Set([]),
  javascript: new Set([]),
};

const BUILTINS = new Set(["len", "Math", "floor", "size", "length", "binarySearch", "binary_search"]);

const TOKEN_PATTERN =
  /(\s+|[A-Za-z_][A-Za-z0-9_]*|-?\d+|===|==|<=|>=|\/\/|[+\-*/<>=(){}[\],.:;&])/g;

export function tokenizeCodeLine(
  line: string,
  language: ExecutionLanguageId
): SyntaxToken[] {
  const keywords = KEYWORDS_BY_LANG[language];
  const types = TYPES_BY_LANG[language];
  const tokens: SyntaxToken[] = [];

  let lastIndex = 0;
  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const matchIndex = match.index ?? 0;
    if (matchIndex > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, matchIndex), kind: "plain" });
    }

    const text = match[0];
    let kind: SyntaxTokenKind = "plain";

    if (/^\s+$/.test(text)) {
      kind = "plain";
    } else if (/^-?\d+$/.test(text)) {
      kind = "number";
    } else if (keywords.has(text)) {
      kind = "keyword";
    } else if (types.has(text)) {
      kind = "type";
    } else if (BUILTINS.has(text)) {
      kind = "builtin";
    } else if (/^(?:===|==|<=|>=|\/\/|[+\-*/<>=&])$/.test(text)) {
      kind = "operator";
    }

    tokens.push({ text, kind });
    lastIndex = matchIndex + text.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), kind: "plain" });
  }

  return tokens;
}
