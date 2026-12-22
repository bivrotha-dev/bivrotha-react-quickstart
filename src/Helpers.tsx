// region: helpers
import { ConsentGate, TrackClick, TrackView } from "@bivrotha/react/components";
import { captureClickIds, hashIdentifier } from "@bivrotha/sdk/helpers";

// Only for a visitor who agreed to advertising; keeps gclid, fbclid and the other click ids of the landing URL.
export const keepClickIds = () => captureClickIds();

export const hashedEmail = (email: string) => hashIdentifier("email", email);

export function Offer() {
  return (
    <ConsentGate purpose="advertising" fallback={<p>Ads are off.</p>}>
      <TrackView event="offer_seen" props={{ offer: "spring" }}>
        <TrackClick event="offer_click" props={{ offer: "spring" }}>
          <button type="button">See the offer</button>
        </TrackClick>
      </TrackView>
    </ConsentGate>
  );
}
// endregion: helpers
