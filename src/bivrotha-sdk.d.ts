// shortcut: @bivrotha/sdk ships no .d.ts yet; these mirror sdk/js/src/core/types.ts. Delete once it does.
declare module "@bivrotha/sdk" {
  export type Purpose = "analytics" | "personalization";
  export type ConsentStatus = "granted" | "denied" | "unknown";
  export interface ConsentGate {
    status(purpose: Purpose): ConsentStatus;
    subscribe(fn: () => void): () => void;
  }
  export function init(opts: { propertyKey: string; consent?: "cookiemon" | ConsentGate; endpoint?: string; debug?: boolean }): void;
  export function track(name: string, attrs?: Record<string, unknown>): void;
  export function identify(ids: { accountId: string }): void;
}
