"use client";

import { useState } from "react";
import HoleMap from "./HoleMap";
import HoleTerrainControls, { changeTreeType } from "./HoleTerrainControls";
import RaisedBasketControls from "./RaisedBasketControls";
import MandoControls, { withMandos } from "./MandoControls";
import { clearMandoTrees, mandoPlacement } from "@/lib/game/mandos";
import { TREE_TYPES } from "@/lib/game/terrain";
import { Slider } from "./ThrowControls";
import {
  DEFAULT_SETTINGS, FT, createHole, distance, feet, holeLength, inWater, suggestedPar,
  type Density, type Hole, type HoleSettings, type Point, type TreeType,
} from "@/lib/game/holes";

type Tool = "basket" | "dogleg" | "tree" | "water" | "remove" | "hill" | "dip" | "mando";

export default function HoleEditor({
  initial,
  onSave,
}: {
  initial?: Hole | null;
  onSave: (hole: Hole) => void;
}) {
  const [settings, setSettings] = useState<HoleSettings>(() => initial ? {
    ...DEFAULT_SETTINGS,
    name: initial.name,
    distance: Math.max(50, Math.min(800, feet(holeLength(initial)))),
    par: initial.par,
    fairwayWidth: Math.max(25, Math.min(150, feet(initial.fairwayWidth))),
    ...(initial.forest ? { forest: initial.forest } : {}),
  } : DEFAULT_SETTINGS);
  const [hole, setHole] = useState<Hole>(() => initial
    ? { ...initial }
    : createHole("custom-draft", DEFAULT_SETTINGS));
  const [tool, setTool] = useState<Tool>("tree");
  const [error, setError] = useState("");
  const [mando, setMando] = useState(0);
  const [treeType, setTreeType] = useState<TreeType | "">("");

  function regenerate(patch: Partial<HoleSettings>) {
    const next = { ...settings, ...patch };
    if (patch.distance !== undefined && patch.par === undefined) next.par = suggestedPar(patch.distance);
    setSettings(next);
    const generated = createHole(initial?.id ?? "custom-draft", { ...next, forest: hole.forest ?? next.forest });
    const clearance = hole.canopy?.height;
    setHole({
      ...generated,
      ...(hole.terrain ? { terrain: hole.terrain } : {}),
      ...(hole.canopy ? { canopy: hole.canopy } : {}),
      ...(hole.raisedBasket ? { raisedBasket: hole.raisedBasket } : {}),
      ...(hole.mandos ? { mandos: hole.mandos } : {}),
      trees: clearance ? generated.trees.map((t) => t.kind === "overhanging" ? { ...t, clearance } : t) : generated.trees,
    });
    setError("");
  }

  function pick(p: Point) {
    setError("");
    const tee = hole.path[0];
    const basket = hole.path[hole.path.length - 1];
    if (tool === "mando") {
      const mandos = hole.mandos ?? [];
      if (!mandos.length) { setError("Add a mando first."); return; }
      const index = Math.min(mando, mandos.length - 1);
      setHole(withMandos(hole, mandos.map((m, i) => i === index ? { ...m, ...mandoPlacement(hole, p) } : m)));
    } else if (tool === "basket") {
      if (distance(p, tee) < 50 * FT) {
        setError("Place the basket at least 50 ft from the tee.");
        return;
      }
      if (distance(p, tee) > 900 * FT) {
        setError("Place the basket within 900 ft of the tee.");
        return;
      }
      if (hole.water.some((w) => inWater(p, w, 1))) {
        setError("Place the basket on dry ground.");
        return;
      }
      setHole({
        ...hole,
        path: [...hole.path.slice(0, -1), p],
        trees: hole.trees.filter((t) => distance(t, p) > 3),
      });
    } else if (tool === "dogleg") {
      setHole({ ...hole, path: [tee, p, basket] });
    } else if (tool === "tree") {
      if (distance(p, tee) < 4 || distance(p, basket) < 3) {
        setError("Keep trees away from the tee and basket.");
        return;
      }
      if (hole.water.some((w) => inWater(p, w))) {
        setError("Place trees on dry ground.");
        return;
      }
      if (hole.trees.length >= 700) {
        setError("This hole has reached the maximum number of trees.");
        return;
      }
      const tree = { ...p, scale: 1.7, pine: hole.trees.length % 3 === 0 };
      const clearance = hole.canopy?.height ?? hole.trees.find((t) => t.kind === "overhanging")?.clearance ?? 2.6;
      setHole({ ...hole, trees: [...hole.trees, treeType ? changeTreeType(tree, treeType, clearance) : tree] });
    } else if (tool === "hill" || tool === "dip") {
      if (distance(p, tee) < 7) {
        setError("Keep hills and dips away from the tee.");
        return;
      }
      const mounds = hole.terrain?.mounds ?? [];
      if (mounds.length >= 40) {
        setError("This hole has reached the maximum number of hills and dips.");
        return;
      }
      setHole({
        ...hole,
        terrain: {
          ...(hole.terrain ?? { elevation: 0, undulation: 0 }),
          mounds: [...mounds, { ...p, height: tool === "hill" ? 3 : -3, radius: 12 }],
        },
      });
    } else if (tool === "water") {
      const water = { ...p, rx: 5, rz: 7, rotation: 0 };
      if (inWater(tee, water, 1) || inWater(basket, water, 1)) {
        setError("Keep water away from the tee and basket.");
        return;
      }
      if (hole.water.length >= 30) {
        setError("This hole has reached the maximum number of water hazards.");
        return;
      }
      setHole({
        ...hole,
        water: [...hole.water, water],
        trees: hole.trees.filter((t) => !inWater(t, water, 1)),
      });
    } else {
      let nearest = -1;
      let nearestDistance = 5;
      hole.trees.forEach((t, i) => {
        const d = distance(t, p);
        if (d < nearestDistance) {
          nearest = i;
          nearestDistance = d;
        }
      });
      if (nearest >= 0) {
        setHole({ ...hole, trees: hole.trees.filter((_, i) => i !== nearest) });
      } else {
        const mounds = hole.terrain?.mounds ?? [];
        const moundIndex = mounds.findIndex((m) => distance(m, p) < m.radius * 0.5);
        if (moundIndex >= 0 && hole.terrain) {
          setHole({ ...hole, terrain: { ...hole.terrain, mounds: mounds.filter((_, i) => i !== moundIndex) } });
          return;
        }
        const waterIndex = hole.water.findIndex((w) => inWater(p, w));
        if (waterIndex >= 0) setHole({ ...hole, water: hole.water.filter((_, i) => i !== waterIndex) });
      }
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="space-y-4 rounded-xl border border-line bg-card p-4">
        <h2 className="font-display text-2xl">{initial ? "Edit your hole" : "Create your own hole"}</h2>
        <label className="block text-sm">
          Hole name
          <input
            value={hole.name}
            maxLength={60}
            onChange={(e) => {
              const name = e.target.value;
              setHole((h) => ({ ...h, name }));
              setSettings((s) => ({ ...s, name }));
            }}
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
          />
        </label>
        <Slider label="Distance" min={50} max={800} step={10} value={settings.distance} display={`${settings.distance} ft`} onChange={(v) => regenerate({ distance: v })} />
        <label className="block text-sm">
          Par
          <select
            value={hole.par}
            onChange={(e) => {
              const par = Number(e.target.value);
              setSettings((s) => ({ ...s, par }));
              setHole((h) => ({ ...h, par }));
            }}
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
          >
            {[2, 3, 4, 5, 6].map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <Slider
          label="Dogleg"
          min={-60}
          max={60}
          step={5}
          value={settings.dogleg}
          display={settings.dogleg === 0 ? "Straight" : `${Math.abs(settings.dogleg)}° ${settings.dogleg < 0 ? "left" : "right"}`}
          onChange={(v) => regenerate({ dogleg: v })}
        />
        <Slider label="Fairway width" min={25} max={150} step={5} value={settings.fairwayWidth} display={`${settings.fairwayWidth} ft`} onChange={(v) => regenerate({ fairwayWidth: v })} />
        <label className="block text-sm">
          Trees
          <select
            value={settings.density}
            onChange={(e) => regenerate({ density: e.target.value as Density })}
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
          >
            <option value="open">Open</option>
            <option value="scattered">Scattered</option>
            <option value="wooded">Wooded</option>
            <option value="dense">Very wooded</option>
          </select>
        </label>
        <RaisedBasketControls hole={hole} onChange={setHole} />
        <MandoControls hole={hole} onChange={setHole} selected={mando} onSelect={(i) => { setMando(i); setTool("mando"); }} />
        <HoleTerrainControls hole={hole} onChange={setHole} showClearance={treeType === "overhanging"} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={settings.water} onChange={(e) => regenerate({ water: e.target.checked })} className="accent-[#3dff6e]" />
          Add a water hazard
        </label>
        <button type="button" onClick={() => regenerate({ seed: Math.floor(Math.random() * 1000000) })} className="w-full rounded-full border border-line px-4 py-2 text-sm">
          Randomize trees
        </button>
        <p className="text-xs text-muted">Changing the layout settings regenerates the map. Your custom holes are saved in this browser.</p>
      </div>

      <div className="min-w-0 rounded-xl border border-line bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl">{hole.name || "Custom hole"}</h3>
            <p className="text-sm text-muted">{feet(holeLength(hole))} ft · Par {hole.par} · {hole.trees.length} trees</p>
          </div>
          <button
            type="button"
            onClick={() => {
              const id = initial?.id ?? `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
              onSave({ ...clearMandoTrees(hole), id, name: hole.name.trim() || "Custom hole" });
            }}
            className="rounded-full bg-neon px-5 py-2 font-semibold text-desk"
          >
            Save and play
          </button>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {([
            ["tree", "Add tree"],
            ["water", "Add water"],
            ["hill", "Add hill"],
            ["dip", "Add dip"],
            ["remove", "Remove obstacle"],
            ["dogleg", "Move dogleg"],
            ["basket", "Move basket"],
            ...(hole.mandos?.length ? [["mando", "Move mando"]] : []),
          ] as Array<[Tool, string]>).map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={tool === id}
              onClick={() => setTool(id)}
              className={`rounded-full border px-3 py-1.5 text-sm ${tool === id ? "border-neon bg-neon/15 text-neon" : "border-line text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tool === "tree" && (
          <label className="mb-3 flex items-center gap-2 text-sm">
            Tree to add
            <select
              value={treeType}
              onChange={(e) => setTreeType(e.target.value as TreeType | "")}
              className="rounded-lg border border-line bg-inset px-3 py-1.5"
            >
              <option value="">Deciduous and pine</option>
              {TREE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
        )}
        <HoleMap hole={hole} onPick={pick} className="h-[480px] sm:h-[620px]" />
        <p className="mt-2 text-sm text-muted">Choose a tool, then click the map to edit the hole.</p>
        {error ? <p role="alert" className="mt-2 text-sm text-[#ff8f8f]">{error}</p> : null}
      </div>
    </div>
  );
}
