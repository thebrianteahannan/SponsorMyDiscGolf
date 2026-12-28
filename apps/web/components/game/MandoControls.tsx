"use client";

import { Slider } from "./ThrowControls";
import { FT, holeLength, type Hole } from "@/lib/game/holes";
import { MANDO_KINDS, MANDO_WIDTH, MAX_MANDOS, newMando, type Mando, type MandoKind } from "@/lib/game/mandos";
import { formatDistance, useDistanceUnit } from "@/lib/game/units";

export function withMandos(hole: Hole, mandos: Mando[]): Hole {
  const next = { ...hole };
  if (mandos.length) next.mandos = mandos;
  else delete next.mandos;
  return next;
}

export default function MandoControls({ hole, onChange, selected, onSelect }: {
  hole: Hole;
  onChange: (hole: Hole) => void;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const unit = useDistanceUnit();
  const mandos = hole.mandos ?? [];
  const update = (i: number, patch: Partial<Mando>) => onChange(withMandos(hole, mandos.map((m, j) => j === i ? { ...m, ...patch } : m)));

  return (
    <fieldset data-mando-controls="" className="space-y-3 border-t border-line pt-4">
      <legend className="pr-2 text-sm font-semibold">Mandos</legend>
      <div className="flex flex-wrap gap-2">
        {MANDO_KINDS.map((k) => (
          <button key={k.id} type="button" title={k.help} disabled={mandos.length >= MAX_MANDOS}
            onClick={() => { onChange(withMandos(hole, [...mandos, newMando(k.id, mandos.length)])); onSelect(mandos.length); }}
            className="rounded-full border border-line px-3 py-1.5 text-xs hover:border-neon disabled:opacity-40">
            + {k.label}
          </button>
        ))}
      </div>
      {mandos.map((m, i) => (
        <div key={i} onFocus={() => onSelect(i)} onPointerDown={() => onSelect(i)} className={`space-y-2 rounded-lg border p-3 ${selected === i ? "border-neon" : "border-line"}`}>
          <div className="flex items-center gap-2">
            <select aria-label={`Mando ${i + 1} type`} value={m.kind} onChange={(e) => update(i, { kind: e.target.value as MandoKind })} className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-2 py-1.5 text-sm">
              {MANDO_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
            <button type="button" aria-label={`Remove mando ${i + 1}`} onClick={(e) => { e.stopPropagation(); onChange(withMandos(hole, mandos.filter((_, j) => j !== i))); onSelect(0); }} className="rounded border border-line px-2 py-1 text-xs text-muted">Remove</button>
          </div>
          <p className="text-xs text-muted">{MANDO_KINDS.find((k) => k.id === m.kind)!.help}</p>
          <Slider label="Distance from tee" min={10} max={90} step={1} value={Math.round(m.at * 100)} display={formatDistance(holeLength(hole) * m.at, unit)} onChange={(v) => update(i, { at: v / 100 })} />
          <Slider label="Left / right" min={-20} max={20} step={1} value={m.offset} display={m.offset === 0 ? "Center" : `${formatDistance(Math.abs(m.offset), unit)} ${m.offset < 0 ? "left" : "right"}`} onChange={(v) => update(i, { offset: v })} />
          <Slider label={m.kind === "single" ? "Marker offset" : "Gap width"} min={MANDO_WIDTH.min} max={MANDO_WIDTH.max} step={5} value={Math.round(m.width / FT)} display={formatDistance(m.width, unit)} onChange={(v) => update(i, { width: v * FT })} />
          {m.kind !== "double" ? (
            <button type="button" onClick={() => update(i, { side: m.side === 1 ? -1 : 1 })} className="w-full rounded-full border border-line px-3 py-1.5 text-xs hover:border-neon">
              Pass {m.side === 1 ? "right" : "left"} of the {m.kind === "triple" ? "first " : ""}marker · Flip
            </button>
          ) : null}
        </div>
      ))}
      {mandos.length ? <p className="text-xs text-muted">Missing a mando adds one penalty stroke and returns the player to their previous lie. Trees in the mando path are cleared when you save.</p> : null}
    </fieldset>
  );
}
