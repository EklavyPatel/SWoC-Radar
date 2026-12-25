import { useEffect, useSyncExternalStore } from "react";
import {
  analyticsAvailable,
  consentChoice,
  subscribeConsent,
  setConsent,
  trackPageView,
} from "./analytics";

export function AnalyticsChoice({ pathname }: { pathname?: string }) {
  const choice = useSyncExternalStore(subscribeConsent, consentChoice);
  useEffect(() => {
    if (!pathname || choice !== "allow") return;
    const view = () => trackPageView(pathname);
    view();
    document.addEventListener("visibilitychange", view);
    return () => document.removeEventListener("visibilitychange", view);
  }, [choice, pathname]);
  if (!analyticsAvailable || (pathname && choice)) return null;
  return (
    <section className="notice" aria-label="Analytics preferences">
      <p>
        Optional Google Analytics uses cookies to measure visits, return visits
        and feature use. Change your choice in Preferences.
      </p>
      <div className="row wrap">
        <button
          className="choice"
          aria-pressed={choice === "allow"}
          onClick={() => setConsent("allow")}
        >
          Allow analytics
        </button>
        <button
          className="choice"
          aria-pressed={choice === "decline"}
          onClick={() => setConsent("decline")}
        >
          Decline analytics
        </button>
      </div>
    </section>
  );
}
