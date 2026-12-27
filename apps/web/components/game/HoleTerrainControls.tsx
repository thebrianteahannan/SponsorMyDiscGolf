"use client";

import { Slider } from "./ThrowControls";
import { FT, distance, holeLength, inWater, pointAlong, type Hole, type Terrain, type Tree, type TreeType } from "@/lib/game/holes";
import { TREE_TYPES, hasTerrain, terrainHeight } from "@/lib/game/terrain";
import { formatDistance, useDistanceUnit } from "@/lib/game/units";

const selectClass = "mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2";

export function changeTreeType(tree: Tree, kind: TreeType, clearance = 2.6): Tree {
  const next: Tree = { ...tree, kind, pine: kind === "pine" };
  delete next.clearance;
  if (kind === "overhanging") next.clearance = clearance;
  return next;
}

export function forestTrees(trees: Tree[], forest: TreeType | "mixed", clearance = 2.6): Tree[] {
  const mixed: TreeType[] = ["deciduous", "pine", "birch", "oak", "willow", "deciduous"];
  return trees.map((t, i) => changeTreeType(
    t,
    forest === "mixed" ? mixed[(i * 7 + Math.floor(t.scale * 10)) % mixed.length] : forest,
    clearance,
  ));
}

export default function HoleTerrainControls({
  hole,
  onChange,
  showClearance = false,
}: {
  hole: Hole;
  onChange: (hole: Hole) => void;
  showClearance?: boolean;
}) {
  const unit = useDistanceUnit();
  const terrain: Terrain = hole.terrain ?? { elevation: 0, undulation: 0 };
  const clearance = hole.canopy?.height ?? hole.trees.find((t) => t.kind === "overhanging")?.clearance ?? 2.6;
  const show = (m: number) => formatDistance(m, unit);

  function setTerrain(patch: Partial<Terrain>) {
    onChange({ ...hole, terrain: { ...terrain, ...patch } });
  }

  function setClearance(height: number) {
    onChange({
      ...hole,
      ...(hole.canopy ? { canopy: { height } } : {}),
      trees: hole.trees.map((t) => t.kind === "overhanging" ? { ...t, clearance: height } : t),
    });
  }

  const profile = Array.from({ length: 41 }, (_, i) => terrainHeight(hole, pointAlong(hole.path, i / 40)));
  const low = Math.min(-1, ...profile), high = Math.max(1, ...profile);
  const points = profile.map((h, i) => `${i / 40 * 300},${70 - (h - low) / (high - low) * 60}`).join(" ");

  return (
    <>
      <label className="block text-sm">
        Tree types
        <select
          value={hole.forest ?? ""}
          onChange={(e) => {
            const forest = e.target.value as TreeType | "mixed";
            onChange({ ...hole, forest, trees: forestTrees(hole.trees, forest, clearance) });
          }}
          className={selectClass}
        >
          {!hole.forest && <option value="" disabled>Deciduous and pine</option>}
          <option value="mixed">Mixed forest</option>
          {TREE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>

      <fieldset className="space-y-3 border-t border-line pt-4">
        <legend className="pr-2 text-sm font-semibold">Terrain</legend>
        <Slider
          label="Basket elevation"
          min={-100}
          max={100}
          step={5}
          value={Math.round(terrain.elevation / FT)}
          display={terrain.elevation === 0 ? "Level" : `${show(Math.abs(terrain.elevation))} ${terrain.elevation > 0 ? "uphill" : "downhill"}`}
          onChange={(v) => setTerrain({ elevation: v * FT })}
        />
        <Slider
          label="Rolling hills"
          min={0}
          max={20}
          step={1}
          value={Math.round(terrain.undulation / FT)}
          display={terrain.undulation ? show(terrain.undulation) : "None"}
          onChange={(v) => setTerrain({ undulation: v * FT })}
        />
        {hasTerrain(hole) && (
          <>
            <svg viewBox="0 0 300 80" className="block w-full rounded-lg bg-inset" role="img" aria-label="Elevation profile from tee to basket">
              <polygon points={`0,80 ${points} 300,80`} fill="#4d8b43" opacity={0.65} />
              <polyline points={points} fill="none" stroke="#3dff6e" strokeWidth={2} />
            </svg>
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Tee to basket · {show(holeLength(hole))}</span>
              <button type="button" className="underline" onClick={() => {
                const next = { ...hole };
                delete next.terrain;
                onChange(next);
              }}>Flatten terrain</button>
            </div>
          </>
        )}
      </fieldset>

      <fieldset className="space-y-3 border-t border-line pt-4">
        <legend className="pr-2 text-sm font-semibold">Overhanging trees</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(hole.canopy)}
            onChange={(e) => {
              if (e.target.checked) {
                const trees = [...hole.trees];
                const length = holeLength(hole);
                for (let along = 8; along < length - 5 && trees.length < 698; along += 9) {
                  const p = pointAlong(hole.path, along / length);
                  for (const side of [-1, 1]) {
                    const offset = (hole.fairwayWidth / 2 + 1.5) * side;
                    const position = { x: p.x + Math.cos(p.heading) * offset, z: p.z - Math.sin(p.heading) * offset };
                    if (hole.water.some((w) => inWater(position, w, 1))) continue;
                    if (trees.some((t) => distance(t, position) < 5)) continue;
                    trees.push({ ...position, scale: 1.5, pine: false, kind: "overhanging", clearance });
                  }
                }
                onChange({ ...hole, canopy: { height: clearance }, trees });
              }
              else {
                const next = { ...hole };
                delete next.canopy;
                onChange(next);
              }
            }}
            className="accent-[#3dff6e]"
          />
          Cover the fairway with a low canopy
        </label>
        {(showClearance || hole.canopy || hole.trees.some((t) => t.kind === "overhanging")) && (
          <>
            <Slider
              label="Canopy height"
              min={6}
              max={20}
              step={1}
              value={Math.round(clearance / FT)}
              display={show(clearance)}
              onChange={(v) => setClearance(v * FT)}
            />
            <p className="text-xs text-muted">Lower your launch angle to throw underneath the branches.</p>
          </>
        )}
      </fieldset>
    </>
  );
}
