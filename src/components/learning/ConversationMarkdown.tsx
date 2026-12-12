"use client";

import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import styles from "./ConversationMarkdown.module.css";

export function ConversationMarkdown({ content }: { content: string }) {
  return <div className={styles.content}><ReactMarkdown
    remarkPlugins={[remarkMath]}
    rehypePlugins={[[rehypeKatex, { trust: false, maxExpand: 100, maxSize: 10, output: "htmlAndMathml" }]]}
    skipHtml disallowedElements={["img", "a", "svg"]} unwrapDisallowed
  >{content}</ReactMarkdown></div>;
}
