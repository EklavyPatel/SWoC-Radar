import { it, expect, vi, afterEach } from "vitest";
import { PublicClient, username } from "../../src/github";
const path = "/users/test",
  signal = new AbortController().signal;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("normalizes public handles", () => {
  for (const name of ["abc", "@abc", "https://github.com/abc/"])
    expect(username(name)).toBe("abc");
  for (const name of [
    "https://bad.com/abc",
    "a..b",
    "-a",
    "a--b",
    "https://github.com/a/repo",
    "",
  ])
    expect(() => username(name)).toThrow();
});
it("deduplicates and caches reads, forbids arbitrary targets", async () => {
  const f = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", f);
  const c = new PublicClient();
  await Promise.all([c.get(path, signal), c.get(path, signal)]);
  await c.get(path, signal);
  expect(f).toHaveBeenCalledTimes(1);
  await expect(c.get("/repos/a/../issues/1", signal)).rejects.toThrow();
  await expect(c.get("https://example.com", signal)).rejects.toThrow();
  await expect(c.get(path, AbortSignal.abort())).rejects.toThrow();
});
it.each([403, 429, 404, 500, 304])("handles HTTP %d", async (status) => {
  const f = vi.fn(async () => new Response(null, { status }));
  vi.stubGlobal("fetch", f);
  const client = new PublicClient();
  await expect(client.get(path, signal)).rejects.toThrow();
  if ([403, 429].includes(status)) {
    await expect(client.get("/users/b", signal)).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(1);
  }
});
it("times out and respects cancellation", async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    (_: string, opts: RequestInit) =>
      new Promise((_, reject) =>
        opts.signal?.addEventListener("abort", () => reject(Error())),
      ),
  );
  const c = new PublicClient();
  const slow = expect(c.get(path, signal)).rejects.toThrow(/timed out/);
  await vi.advanceTimersByTimeAsync(12001);
  await slow;
  const ac = new AbortController();
  const cancelled = expect(c.get(path, ac.signal)).rejects.toThrow(/Cancel/);
  await vi.advanceTimersByTimeAsync(2);
  ac.abort();
  await cancelled;
});
