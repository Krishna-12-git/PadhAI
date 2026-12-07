"use client";

import ReactMarkdown from "react-markdown";

export function ConversationMarkdown({ content }: { content: string }) {
  return <ReactMarkdown skipHtml disallowedElements={["img", "a"]} unwrapDisallowed>{content}</ReactMarkdown>;
}
