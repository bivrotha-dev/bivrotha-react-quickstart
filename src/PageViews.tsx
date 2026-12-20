// region: pageviews
import { useBivrotha } from "@bivrotha/react";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** One page_view per route: on load and on every client-side navigation. Held until consent is granted. */
export function PageViews() {
  const bv = useBivrotha();
  const { pathname } = useLocation();
  useEffect(() => {
    bv?.track("page_view", { path: pathname });
  }, [bv, pathname]);
  return null;
}
// endregion: pageviews
