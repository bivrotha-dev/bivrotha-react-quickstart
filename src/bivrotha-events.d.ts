// Generated from the Bivrotha tracking plan. Do not edit; re-run `bivrotha generate`.

export type Events = {
  cta_clicked: {
    cta: string;
  };
  page_view: {
    path: string;
  };
};

declare module "@bivrotha/sdk" {
  interface Register {
    events: Events;
  }
}
