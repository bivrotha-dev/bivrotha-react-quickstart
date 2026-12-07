import { identify, track } from "@bivrotha/sdk";
import { useState } from "react";
import { consentStatus, setConsent } from "./consent";

export function App() {
  const [consent, setStatus] = useState(consentStatus);

  const choose = (granted: boolean) => {
    setConsent(granted);
    setStatus(consentStatus());
  };

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "2rem auto" }}>
      <h1>Bivrotha React quickstart</h1>
      <p>Analytics consent: <strong>{consent}</strong></p>
      <button type="button" onClick={() => track("cta_clicked", { cta: "demo" })}>Track a click</button>{" "}
      <button type="button" onClick={() => identify({ accountId: "user_123" })}>Identify as user_123</button>{" "}
      <button type="button" onClick={() => choose(false)}>Withdraw consent</button>
      <p>While consent is unknown events wait in memory; declined, they are dropped.</p>
      {consent === "unknown" && (
        <div role="dialog" aria-label="Cookie consent" style={{ position: "fixed", bottom: 16, left: 16, right: 16, padding: 16, background: "#111", color: "#fff", borderRadius: 8 }}>
          We use first-party analytics to improve this site.{" "}
          <button type="button" onClick={() => choose(true)}>Accept</button>{" "}
          <button type="button" onClick={() => choose(false)}>Decline</button>
        </div>
      )}
    </main>
  );
}
