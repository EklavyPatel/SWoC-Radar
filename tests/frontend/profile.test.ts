import { it, expect, vi, afterEach } from "vitest";
import { analyze, mergeSkills } from "../../src/ProfileReview";
import { PublicClient } from "../../src/github";
import { initial } from "../../src/data";
const repo = {
  owner: { login: "tester" },
  name: "app",
  archived: false,
  fork: false,
  private: false,
  language: "Python",
};
const signal = new AbortController().signal;
function mock(...values: unknown[]) {
  const f = vi.fn(async () => new Response(JSON.stringify(values.shift())));
  vi.stubGlobal("fetch", f);
  return f;
}
afterEach(() => vi.unstubAllGlobals());
it("separates detected and confirmed skills", async () => {
  const f = mock(
    { login: "tester", type: "User" },
    [
      repo,
      { ...repo, language: "Java", fork: true },
      { ...repo, archived: true },
      { ...repo, name: "other", language: null },
    ],
    { Python: 2, TypeScript: 2 },
    {},
  );
  const result = await analyze("@tester", signal, true, new PublicClient());
  expect(result.detected[0]).toBe("Python");
  expect(result.skipped).toBe(1);
  expect(f).toHaveBeenCalledTimes(4);
  const p = { ...initial.profile, skills: ["CSS"] };
  expect(mergeSkills(p, ["Python"], false).skills).toEqual(["CSS", "Python"]);
  expect(mergeSkills(p, ["Python"], true).skills).toEqual(["Python"]);
  expect(p.skills).toEqual(["CSS"]);
});
it("handles empty, archived and fork-only accounts", async () => {
  for (const repos of [
    [],
    [{ ...repo, archived: true }],
    [{ ...repo, fork: true }],
    [{ ...repo, name: "other", language: null }],
  ]) {
    mock({ login: "tester", type: "User" }, repos);
    const result = await analyze("tester", signal, false, new PublicClient());
    expect(result.examined).toBe(repos.length);
    expect(result.detected.length).toBe(repos[0]?.fork ? 1 : 0);
  }
  mock({ login: "tester", type: "Organization" });
  await expect(
    analyze("tester", signal, false, new PublicClient()),
  ).rejects.toThrow(/personal/);
});
