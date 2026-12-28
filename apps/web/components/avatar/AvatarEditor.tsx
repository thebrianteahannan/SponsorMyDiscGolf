"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useContext, useMemo, useState } from "react";
import { GameHoleContext, saveReturnHole } from "@/components/game/gameReturn";
import { DEFAULT_AVATAR, FACIAL_HAIR, HEIGHT_RANGE, WIDTH_RANGE, buildForWidth, formatHeight, randomAvatar, type Avatar, type ShirtPrint } from "@/lib/game/avatar";

const AvatarPreview = dynamic(() => import("./AvatarPreview"), {
  ssr: false,
  loading: () => <div className="h-80 rounded-xl bg-inset" />,
});

const inputClass = "mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2 text-sm";

export default function AvatarEditor({
  initial,
  loggedIn,
  shirtPrint,
  onSave,
  onCancel,
}: {
  initial: Avatar | null;
  loggedIn: boolean;
  shirtPrint?: ShirtPrint;
  onSave: (avatar: Avatar) => Promise<void>;
  onCancel?: () => void;
}) {
  const hole = useContext(GameHoleContext);
  const [draft, setDraft] = useState<Avatar>(() => initial ?? { ...DEFAULT_AVATAR });
  const preview = useMemo(() => ({ ...draft, ...shirtPrint }), [draft, shirtPrint]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function set<K extends keyof Avatar>(key: K, value: Avatar[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  function color(key: "skin" | "hair" | "shirt" | "pants" | "shoes" | "hatColor", label: string) {
    return (
      <label className="flex items-center justify-between gap-2 rounded-lg border border-line bg-inset px-3 py-2 text-sm">
        {label}
        <input
          type="color"
          value={draft[key]}
          onChange={(e) => set(key, e.target.value)}
          className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent"
        />
      </label>
    );
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      await onSave(draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your avatar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div>
        <AvatarPreview avatar={preview} className="h-80 sm:h-[440px]" />
        <button type="button" disabled={saving} onClick={() => setDraft(randomAvatar())} className="mt-3 w-full rounded-full border border-line px-4 py-2 text-sm font-semibold">
          Randomize avatar
        </button>
      </div>
      <fieldset disabled={saving} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Height <span className="text-neon">{formatHeight(draft.height)}</span>
            <input
              type="range"
              min={HEIGHT_RANGE.min}
              max={HEIGHT_RANGE.max}
              step={1}
              value={draft.height}
              aria-valuetext={formatHeight(draft.height)}
              onChange={(e) => set("height", Number(e.target.value))}
              className="mt-3 block w-full cursor-pointer accent-[#3dff6e]"
            />
          </label>
          <label className="text-sm">
            Width <span className="text-neon">{Math.round(draft.width * 100)}%</span>
            <input
              type="range"
              min={WIDTH_RANGE.min}
              max={WIDTH_RANGE.max}
              step={0.01}
              value={draft.width}
              aria-valuetext={`${Math.round(draft.width * 100)}%`}
              onChange={(e) => {
                const width = Number(e.target.value);
                setDraft((d) => ({ ...d, width, build: buildForWidth(width) }));
              }}
              className="mt-3 block w-full cursor-pointer accent-[#3dff6e]"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {color("skin", "Skin")}
          {color("hair", "Hair color")}
          <label className="text-sm">
            Hair style
            <select className={inputClass} value={draft.hairStyle} onChange={(e) => set("hairStyle", e.target.value as Avatar["hairStyle"])}>
              <option value="short">Short</option>
              <option value="long">Long</option>
              <option value="curly">Curly</option>
              <option value="ponytail">Ponytail</option>
              <option value="bald">Bald</option>
            </select>
          </label>
          <label className="text-sm">
            Bangs
            <select
              className={inputClass}
              value={draft.bangs ? "yes" : "no"}
              disabled={draft.hairStyle === "bald"}
              onChange={(e) => set("bangs", e.target.value === "yes")}
            >
              <option value="yes">Bangs</option>
              <option value="no">No bangs</option>
            </select>
          </label>
          <label className="text-sm">
            Facial hair
            <select className={inputClass} value={draft.facialHair} onChange={(e) => set("facialHair", e.target.value as Avatar["facialHair"])}>
              {Object.entries(FACIAL_HAIR).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          {color("shirt", "Shirt")}
          <label className="text-sm">
            Shirt style
            <select className={inputClass} value={draft.shirtStyle} onChange={(e) => set("shirtStyle", e.target.value as Avatar["shirtStyle"])}>
              <option value="dryfit">Dry fit</option>
              <option value="polo">Polo</option>
            </select>
          </label>
          <label className="text-sm">
            Sleeves
            <select className={inputClass} value={draft.sleeves} onChange={(e) => set("sleeves", e.target.value as Avatar["sleeves"])}>
              <option value="short">Short sleeves</option>
              <option value="long">Long sleeves</option>
            </select>
          </label>
          {color("pants", "Bottoms color")}
          <label className="text-sm">
            Bottoms
            <select className={inputClass} value={draft.lower} onChange={(e) => set("lower", e.target.value as Avatar["lower"])}>
              <option value="shorts">Shorts</option>
              <option value="pants">Pants</option>
            </select>
          </label>
          {color("shoes", "Shoes")}
          <label className="text-sm">
            Hat
            <select className={inputClass} value={draft.hat} onChange={(e) => set("hat", e.target.value as Avatar["hat"])}>
              <option value="none">None</option>
              <option value="cap">Cap</option>
              <option value="beanie">Beanie</option>
              <option value="sunhat">Sun hat</option>
            </select>
          </label>
          {draft.hat !== "none" ? color("hatColor", "Hat color") : null}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.glasses} onChange={(e) => set("glasses", e.target.checked)} className="accent-[#3dff6e]" />
          Glasses
        </label>
        <p className="text-xs text-muted">
          {loggedIn
            ? "Your avatar will appear in the game and on your profile."
            : <>Your avatar is saved in this browser. <Link href="/login?returnTo=game" onClick={() => saveReturnHole(hole)} className="text-neon underline">Log in</Link> to save an avatar to your profile.</>}
        </p>
        {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void save()} className="rounded-full bg-neon px-5 py-2 font-semibold text-desk disabled:opacity-50">
            {saving ? "Saving…" : "Save avatar"}
          </button>
          {onCancel ? <button type="button" onClick={onCancel} className="rounded-full border border-line px-4 py-2 text-sm">Cancel</button> : null}
        </div>
      </fieldset>
    </div>
  );
}
