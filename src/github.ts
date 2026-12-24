import { browserLimits as limits } from "./features";
export const ownerPattern = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i;
export function username(raw: string) {
  const value = raw
    .trim()
    .replace(/^(?:@|https:\/\/github\.com\/)/i, "")
    .replace(/\/$/, "");
  if (!ownerPattern.test(value) || value.includes("--"))
    throw Error("Enter a public GitHub username or profile URL.");
  return value;
}
const allowed =
  /^\/(?:users\/[A-Za-z\d-]+(?:\/repos\?type=owner&sort=pushed&per_page=100)?|repos\/[A-Za-z\d-]+\/(?!\.{1,2}\/)[\w.-]+\/(?:languages|pulls\/[1-9]\d*|issues\/[1-9]\d*(?:\/(?:timeline|comments)\?per_page=100&page=[1-3])?))$/;
type Reply = { body: unknown; next: boolean; at: number };
async function bounded(response: Response) {
  if (
    !response.body ||
    Number(response.headers.get("content-length")) > limits.maxBytes
  )
    throw Error("GitHub response is missing or too large.");
  const reader = response.body.getReader(),
    decode = new TextDecoder();
  let n = 0,
    text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limits.maxBytes) {
      await reader.cancel();
      throw Error("Response too large. Open GitHub directly.");
    }
    text += decode.decode(value, { stream: true });
  }
  return JSON.parse(text + decode.decode()) as unknown;
}
export class PublicClient {
  private queue = Promise.resolve();
  private cache = new Map<string, Reply>();
  private pending = new Map<string, Promise<Reply>>();
  private used = 0;
  private start = Date.now();
  private blocked = 0;
  clearProfile() {
    for (const key of this.cache.keys())
      if (key.startsWith("/users/") || key.endsWith("/languages"))
        this.cache.delete(key);
  }
  get(path: string, signal: AbortSignal, refresh = false): Promise<Reply> {
    if (!allowed.test(path))
      return Promise.reject(Error("Invalid GitHub target."));
    if (signal.aborted) return Promise.reject(Error("Cancelled."));
    const prior = this.cache.get(path),
      now = Date.now();
    if (!refresh && prior && now - prior.at < limits.cacheMs)
      return Promise.resolve(prior);
    const pending = this.pending.get(path);
    if (pending) return pending;
    const job = this.queue
      .then(async () => {
        signal.throwIfAborted();
        const now = Date.now();
        if (now - this.start >= 3600000) {
          this.used = 0;
          this.start = now;
        }
        if (now < this.blocked || this.used >= limits.requests)
          throw Error(
            "GitHub request limit reached. Try later or open GitHub.",
          );
        if (navigator.onLine === false)
          throw Error("Offline. Reconnect to check GitHub.");
        const controller = new AbortController(),
          abort = () => controller.abort();
        const timer = setTimeout(abort, limits.timeout);
        signal.addEventListener("abort", abort, { once: true });
        try {
          this.used++;
          const r = await fetch("https://api.github.com" + path, {
            credentials: "omit",
            redirect: "error",
            referrerPolicy: "no-referrer",
            cache: "no-store",
            signal: controller.signal,
            headers: {
              Accept: "application/vnd.github+json",
              "X-GitHub-Api-Version": "2022-11-28",
            },
          });
          const remaining = r.headers.get("x-ratelimit-remaining"),
            retry = r.headers.get("retry-after");
          if (
            (remaining !== null && Number(remaining) <= limits.reserve) ||
            retry ||
            r.status === 429 ||
            r.status === 403
          ) {
            const reset = Number(r.headers.get("x-ratelimit-reset")) * 1000;
            const wait = retry
              ? Number.isFinite(+retry)
                ? now + Number(retry) * 1000
                : Date.parse(retry)
              : 0;
            this.blocked = Math.max(now + 60000, wait || 0, reset || 0);
          }
          if (r.status === 304 && prior) return prior;
          if (r.status === 404)
            throw Error(
              "Not found or no longer public. Check the GitHub link.",
            );
          if (r.status === 403 || r.status === 429)
            throw Error("GitHub rate or access limit. Try again later.");
          if (!r.ok || r.status === 304)
            throw Error("GitHub request failed (" + r.status + "). Try later.");
          const reply = {
            at: Date.now(),
            next: /rel="next"/.test(r.headers.get("link") || ""),
            body: await bounded(r),
          };
          for (const [key, value] of this.cache)
            if (now - value.at >= limits.cacheMs) this.cache.delete(key);
          this.cache.set(path, reply);
          return reply;
        } catch (e) {
          if (controller.signal.aborted)
            throw Error(signal.aborted ? "Cancelled." : "GitHub timed out.");
          if (e instanceof TypeError || e instanceof SyntaxError)
            throw Error(
              "Invalid response, redirect or network error. Check GitHub directly.",
            );
          throw e;
        } finally {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
        }
      })
      .finally(() => this.pending.delete(path));
    this.pending.set(path, job);
    this.queue = job.then(
      () => {},
      () => {},
    );
    return job;
  }
}
export const github = new PublicClient();
export function problem(e: unknown) {
  return e instanceof Error && e.name === "Error"
    ? e.message
    : "Incomplete or unexpected GitHub data. Check the original link.";
}
