// region: main
import { BivrothaProvider } from "@bivrotha/react";
import { init } from "@bivrotha/sdk";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { gate } from "./consent";
import { Root } from "./Root";

// Only VITE_ variables reach the browser; the key is the property's public key (bvp_...).
const bv = init({
  propertyKey: import.meta.env.VITE_BIVROTHA_PROPERTY_KEY ?? "",
  consent: gate,
  autocapture: false, // PageViews sends one page_view per route change instead
});

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <BivrothaProvider instance={bv}>
      <BrowserRouter>
        <Root />
      </BrowserRouter>
    </BivrothaProvider>
  </StrictMode>,
);
// endregion: main
