import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ConversationMarkdown } from "@/components/learning/ConversationMarkdown";

it("renders CommonMark and leaves media, links and raw HTML inactive", () => {
  render(<ConversationMarkdown content={`**Hint**

- Try \`push\`.

\`\`\`js
stack.push(1)
\`\`\`

[Example](https://example.com)

![image](https://example.com/test.png)

<script>hidden()</script>`} />);
  expect(screen.getByText("Hint").tagName).toBe("STRONG");
  expect(screen.getByRole("listitem")).toHaveTextContent("Try push.");
  expect(screen.getByText("stack.push(1)").tagName).toBe("CODE");
  expect(screen.getByText("Example")).toBeVisible();
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByText("hidden()")).toBeNull();
});

it("renders inline and display equations with MathML and keeps external math resources inert", () => {
  const { container } = render(<ConversationMarkdown content={String.raw`Solve $3x+5=26$.

$$
\frac{21}{3}=7
$$

$\includegraphics{https://example.com/probe.png}$`} />);
  expect(container.querySelectorAll("math")).toHaveLength(3);
  expect(container.querySelector(".katex-display math")).not.toBeNull();
  expect(container.querySelector("mfrac")).not.toBeNull();
  expect(container.querySelector("img")).toBeNull();
});
