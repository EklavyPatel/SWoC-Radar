import { useEffect, useSyncExternalStore } from "react";
import {
  analyticsAvailable,
  googleAvailable,
  umamiAvailable,
  consentChoice,
  subscribeConsent,
  setConsent,
  trackPageView,
} from "./analytics";

export function AnalyticsChoice({ pathname }: { pathname?: string }) {
  const choice = useSyncExternalStore(subscribeConsent, consentChoice);
  useEffect(() => {
    if (!pathname || choice === "decline") return;
    const view = () => trackPageView(pathname);
    view();
    document.addEventListener("visibilitychange", view);
    return () => document.removeEventListener("visibilitychange", view);
  }, [choice, pathname]);
  if (!analyticsAvailable || (pathname && choice)) return null;
  return (
    <section className="notice" aria-label="Analytics preferences">
      <p>
        {umamiAvailable &&
          "Umami counts page views without cookies by default. Decline to stop future counts. "}
        {googleAvailable &&
          "Google Analytics uses cookies to measure visits and feature use only if you allow it. "}
        Change your choice in Preferences.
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
