import { it, expect } from "vitest";
import { render } from "@testing-library/react";
import Markdown from "../../src/Markdown";
it("renders GFM without HTML or remote images", () => {
  const body = [
    "# Unicode λ",
    "Run `npm test` at `src/file_name.ts`.",
    "",
    "- [x] nested",
    "  - item",
    "",
    "```sh",
    "ls",
    "```",
    "```ts",
    "f()",
    "```",
    "",
    "a | b",
    "--|--",
    "1 | 2",
    "",
    "[bad](javascript:alert(1)) ![img](https://bad.invalid/p)",
    "<script>alert(1)</script>",
  ].join("\n");
  const { container } = render(<Markdown body={body} />);
  expect(container.textContent).toContain("src/file_name.ts");
  expect(container.querySelectorAll("pre")).toHaveLength(2);
  expect(container.querySelector("table")).toBeTruthy();
  expect(container.querySelector("li li")).toBeTruthy();
  expect(container.querySelector("a,img,script")).toBeNull();
});
it.each(["", "[broken](https://x", "https://example.org/" + "x".repeat(33000)])(
  "handles boundary input %#",
  (body) => {
    const { container } = render(<Markdown body={body} />);
    expect(container.textContent).toBeTruthy();
  },
);
