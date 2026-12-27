import { z } from "zod";
import {
  contributionModes,
  experience,
  levels,
  statuses,
  type Issue,
} from "./data";
import { program } from "./program";

const id = import.meta.env.VITE_GA4_MEASUREMENT_ID ?? "";
const base = "https://eklavypatel.github.io/SWoC-Radar/";
const key = "swoc-radar-analytics-consent";
const prefix = "swocradar";
const productionSite =
  import.meta.env.PROD &&
  import.meta.env.MODE === "production" &&
  !import.meta.env.VITEST &&
  !navigator.webdriver &&
  location.origin + location.pathname === base;
export const googleAvailable = productionSite && /^G-[A-Z0-9]{10}$/.test(id);
const website =
  import.meta.env.VITE_UMAMI_WEBSITE_ID ??
  "8732dd68-4526-4cd1-ab13-b2acda2dfca7";
export const umamiAvailable =
  productionSite &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(website);
export const analyticsAvailable = googleAvailable || umamiAvailable;

const sources = [
  "discover",
  "drawer",
  "recommendations",
  "saved",
  "tracker",
  "daily_picks",
  "comparison",
  "other",
] as const;
export type IssueSource = (typeof sources)[number];
function eventSchemas() {
  const yesNo = z.enum(["yes", "no"]);
  const count = z.number().int().nonnegative();
  const discovery = z.object({
    source: z.enum([
      "navigation",
      "home",
      "switch",
      "directory",
      "recommendations",
      "worth_exploring",
      "drawer",
      "ideas",
    ]),
    contribution_mode: z.enum(contributionModes).optional(),
    result_count: count.optional(),
    match_bucket: z.enum(["none", "one", "multiple"]).optional(),
    has_available_issues: yesNo.optional(),
  });
  return {
    project_discovery_opened: discovery,
    idea_projects_viewed: discovery,
    project_details_opened: discovery,
    project_recommendation_clicked: discovery,
    contribution_guide_opened: discovery,
    idea_proposal_started: discovery,
    idea_proposal_copied: discovery,
    idea_destination_clicked: discovery,
    project_information_update_clicked: discovery,
    github_issue_open: z.object({
      source: z.enum(sources),
      difficulty: z.enum(levels.map((x) => x.toLowerCase())).optional(),
      availability: z
        .enum([...statuses.map((x) => x.toLowerCase()), "closed"])
        .optional(),
      swoc_labelled: yesNo.optional(),
    }),
    recommendations_generated: z.object({
      result_count: count,
      has_results: yesNo,
      experience_level: z.enum(experience.map(normalize)),
      skill_count: count,
      swoc_only: yesNo,
    }),
    github_personalized: z.object({
      repositories_examined: count,
      detected_skill_count: count,
      detailed_sampling: yesNo,
    }),
    issues_compared: z.object({ issue_count: z.number().int().min(2).max(3) }),
    live_verification: z.object({
      outcome: z.enum(["success", "unavailable", "rate_limited", "error"]),
    }),
    first_issue_started: z.undefined(),
    issue_saved: z.undefined(),
    tracker_added: z.undefined(),
    daily_picks_opened: z.undefined(),
    search_used: z.undefined(),
    star_github_clicked: z.undefined(),
  };
}
type Events = ReturnType<typeof eventSchemas>;
let events: Events | undefined;
export function normalize(value: string) {
  return value.toLowerCase().replace(/[- ]/g, "_");
}

type Choice = "allow" | "decline" | null;
function readChoice(): Choice {
  try {
    const value = localStorage.getItem(key);
    if (value === "allow" || value === "decline") return value;
  } catch {
    /* Denied storage starts without consent. */
  }
  return null;
}
let choice = analyticsAvailable ? readChoice() : null;
export const consentChoice = () => choice;
const listeners = new Set<() => void>();
export function subscribeConsent(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function analyticsEnabled() {
  return googleAvailable && choice === "allow";
}

type Tag = (...args: unknown[]) => void;
const browser = window as Window & { dataLayer?: unknown[]; gtag?: Tag };
let loading = false,
  ready = false,
  generation = 0;
let page:
  | { page_location: string; page_title: string; page_referrer: string }
  | undefined;
const pending: unknown[][] = [];
function command(...args: unknown[]) {
  try {
    browser.gtag?.(...args);
  } catch {
    /* Measurement is optional. */
  }
}

function applyChoice(next: Choice) {
  if (choice === next) return;
  const withdrawing = choice === "allow";
  choice = next;
  generation++;
  page = undefined;
  pending.length = 0;
  const enabled = analyticsEnabled();
  try {
    if (googleAvailable) Reflect.set(window, "ga-disable-" + id, !enabled);
    if (configured)
      command("consent", "update", {
        analytics_storage: enabled ? "granted" : "denied",
      });
    if (googleAvailable && withdrawing) {
      for (const name of [prefix + "_ga", prefix + "_ga_" + id.slice(2)]) {
        document.cookie =
          name + "=; Max-Age=0; Path=/SWoC-Radar/; Secure; SameSite=Lax";
      }
    }
  } catch {
    /* Storage or the tag may be blocked. */
  }
  listeners.forEach((notify) => notify());
}
export function setConsent(next: Exclude<Choice, null>) {
  if (!analyticsAvailable) return;
  applyChoice(next);
  try {
    localStorage.setItem(key, next);
  } catch {
    /* Session only. */
  }
}
if (analyticsAvailable)
  window.addEventListener("storage", (e) => {
    if (e.key === key || e.key === null) applyChoice(readChoice());
  });

export function initializeAnalytics() {
  if (!analyticsEnabled() || loading) return;
  loading = true;
  try {
    browser.dataLayer ??= [];
    browser.gtag ??= function () {
      browser.dataLayer!.push(arguments);
    };
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    script.onload = () => {
      ready = true;
      if (analyticsEnabled()) configure();
    };
    script.onerror = () => {
      pending.length = 0;
    };
    document.head.appendChild(script);
  } catch {
    /* CSP or an extension can prevent loading. */
  }
}
let configured = false;
function configure() {
  if (!configured) {
    configured = true;
    command("consent", "default", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    command("js", new Date());
    command(
      "set",
      page ?? {
        page_location: base,
        page_title: "SWoC Radar",
        page_referrer: "",
      },
    );
    command("config", id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: "none",
      cookie_path: "/SWoC-Radar/",
      cookie_prefix: prefix,
    });
  }
  for (const args of pending.splice(0)) command(...args);
}
function send(name: string, params: object = {}) {
  if (!analyticsEnabled() || !page) return;
  const args = ["event", name, { ...params, ...page, send_to: id }];
  if (ready) {
    if (!configured) configure();
    if (name === "page_view") command("set", page);
    command(...args);
  } else if (pending.length < 100) pending.push(args);
}
const pages = new Map([
  ["/projects", "Projects"],
  ["/saved", "Saved"],
  ["/tracker", "Tracker"],
  ["/about", "About"],
]);
let lastCounted: string | undefined;
async function countPage(title: string) {
  if (
    !umamiAvailable ||
    choice === "decline" ||
    lastCounted === title ||
    navigator.doNotTrack === "1" ||
    ("globalPrivacyControl" in navigator &&
      navigator.globalPrivacyControl === true)
  )
    return;
  lastCounted = title;
  try {
    await fetch("https://gateway.umami.is/api/send", {
      method: "POST",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "event",
        payload: {
          website,
          hostname: location.hostname,
          url:
            "/SWoC-Radar/" + (title === "Discover" ? "" : title.toLowerCase()),
          title,
        },
      }),
    });
  } catch {
    // A blocked counter must never interrupt navigation.
  }
}
export function trackPageView(pathname: string) {
  if (document.hidden) return;
  const title = pages.get(pathname) ?? "Discover";
  void countPage(title);
  if (!analyticsEnabled()) return;
  if (page?.page_title === title) return;
  const query = new URLSearchParams(location.search);
  const campaign = "utm_source=discord&utm_medium=community&utm_campaign=swoc7";
  const discord = [...new URLSearchParams(campaign)].every(
    ([k, v]) => query.get(k) === v,
  );
  page = {
    page_title: title,
    page_location:
      base +
      (title === "Discover" ? "" : title.toLowerCase()) +
      (discord ? "?" + campaign : ""),
    page_referrer: "",
  };
  initializeAnalytics();
  send("page_view");
}

type EventArgs = {
  [K in keyof Events]: z.infer<Events[K]> extends undefined
    ? [K]
    : [K, z.infer<Events[K]>];
}[keyof Events];
export function trackEvent(...[name, params]: EventArgs) {
  if (!analyticsEnabled()) return;
  events ??= eventSchemas();
  if (!Object.hasOwn(events, name)) return;
  const parsed = events[name].safeParse(params);
  if (parsed.success) send(name, parsed.data);
}

// A delayed completion belongs only to the consent period in which it started.
export function captureTracking(): typeof trackEvent {
  if (!analyticsEnabled()) return () => undefined;
  const start = generation;
  return (...args) => {
    if (start === generation) trackEvent(...args);
  };
}

export function activation(onActivate: () => void) {
  return {
    onClick: (e: { button: number }) => {
      if (e.button === 0) onActivate();
    },
    onAuxClick: (e: { button: number }) => {
      if (e.button === 1) onActivate();
    },
  };
}
export function issueLink(from: IssueSource, item: string | Issue) {
  if (!analyticsAvailable) return;
  return activation(() => {
    if (
      !analyticsEnabled() ||
      !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/issues\/[1-9]\d*\/?(?:[?#].*)?$/i.test(
        typeof item === "string" ? item : item.url,
      )
    )
      return;
    const issue = typeof item === "string" ? undefined : item;
    trackEvent("github_issue_open", {
      source: from,
      ...(issue && {
        difficulty: levels.includes(issue.difficulty)
          ? issue.difficulty.toLowerCase()
          : "unknown",
        availability: issue.liveClosed ? "closed" : issue.status.toLowerCase(),
        swoc_labelled: program(issue).labelled ? "yes" : "no",
      }),
    });
  });
}
