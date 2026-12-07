import { init, track } from "@bivrotha/sdk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { gate } from "./consent";

init({ propertyKey: import.meta.env.VITE_BIVROTHA_PROPERTY_KEY ?? "", consent: gate });
track("page_view", { path: location.pathname }); // held in memory until the banner is answered

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
