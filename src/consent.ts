import type { ConsentGate, ConsentStatus } from "@bivrotha/sdk";

// The SDK is fail-closed: until this gate says "granted" it writes no storage and sends nothing.
const KEY = "bivrotha-consent";
const listeners = new Set<() => void>();

export function consentStatus(): ConsentStatus {
  const v = localStorage.getItem(KEY);
  return v === "granted" || v === "denied" ? v : "unknown";
}

export function setConsent(granted: boolean): void {
  localStorage.setItem(KEY, granted ? "granted" : "denied");
  for (const fn of listeners) fn();
}

// One toggle covers analytics only; personalization stays denied in this demo.
export const gate: ConsentGate = {
  status: (purpose) => (purpose === "analytics" ? consentStatus() : "denied"),
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
