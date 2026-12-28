"use client";

import { Slider } from "./ThrowControls";
import { FT, type Hole } from "@/lib/game/holes";
import { RAISED_BASKET_RANGE, RAISED_BASKET_STYLES, type RaisedBasketStyle } from "@/lib/game/raisedBasket";
import { formatDistance, useDistanceUnit } from "@/lib/game/units";

export default function RaisedBasketControls({ hole, onChange }: { hole: Hole; onChange: (hole: Hole) => void }) {
  const unit = useDistanceUnit();
  const raised = hole.raisedBasket;

  function setStyle(style: RaisedBasketStyle | "") {
    const next = { ...hole };
    if (style) next.raisedBasket = { style, height: raised?.height ?? RAISED_BASKET_RANGE.default * FT };
    else delete next.raisedBasket;
    onChange(next);
  }

  return (
    <fieldset className="space-y-3 border-t border-line pt-4">
      <legend className="pr-2 text-sm font-semibold">Basket</legend>
      <label className="block text-sm">
        Basket style
        <select
          value={raised?.style ?? ""}
          onChange={(e) => setStyle(e.target.value as RaisedBasketStyle | "")}
          className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
        >
          <option value="">On the ground</option>
          {RAISED_BASKET_STYLES.map((s) => <option key={s.id} value={s.id}>Raised · {s.label}</option>)}
        </select>
      </label>
      {raised ? (
        <>
          <Slider
            label="Raised height"
            min={RAISED_BASKET_RANGE.min}
            max={RAISED_BASKET_RANGE.max}
            step={1}
            value={Math.round(raised.height / FT)}
            display={formatDistance(raised.height, unit)}
            onChange={(v) => onChange({ ...hole, raisedBasket: { ...raised, height: v * FT } })}
          />
          <p className="text-xs text-muted">Higher baskets are a little harder to putt into.</p>
        </>
      ) : null}
    </fieldset>
  );
}
