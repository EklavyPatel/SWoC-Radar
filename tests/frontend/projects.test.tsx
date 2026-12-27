import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Projects from "../../src/Projects";
import { markdown } from "../../src/ProjectDetails";
import { initial } from "../../src/data";
import { demoFixture } from "../fixtures/demo";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("discloses evidence and drafts only user input without creating a destination", async () => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  render(
    <Projects
      data={demoFixture()}
      groups={new Map()}
      profile={initial.profile}
      search="?view=ideas"
      tick={0}
      edit={() => {}}
      SearchBox={() => null}
    />,
  );
  expect(screen.getByText("Ideas welcome", { selector: ".mode" })).toBeTruthy();
  expect(screen.queryByText("View issues")).toBeNull();
  fireEvent.click(screen.getByText("Explore project"));
  expect(screen.getByText("Suggest a new tool for gardeners.")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Propose an idea" })).toBeNull();
  fireEvent.click(screen.getByText("Prepare my idea"));
  fireEvent.change(screen.getByLabelText("Proposed idea"), {
    target: { value: "A seed calendar" },
  });
  fireEvent.click(screen.getByText("Copy Markdown"));
  await screen.findByText("Copied Markdown.");
  expect(writeText).toHaveBeenCalledWith("## Proposed idea\n\nA seed calendar");
  expect(markdown(["", "actual problem"])).toBe(
    "## Problem being solved\n\nactual problem",
  );
  Reflect.deleteProperty(navigator, "clipboard");
});
