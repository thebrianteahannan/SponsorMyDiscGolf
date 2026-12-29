import { dogBreed } from "./dogGuide";

export type Companions = { caddie: boolean; dog: string };
export const COMPANION_EVENT = "smdg:companions";
const KEY = "smdg-companions";

export function readCompanions(): Companions {
  try {
    const raw = window.localStorage.getItem(KEY);
    const value = raw ? JSON.parse(raw) as Partial<Companions> : null;
    const dog = typeof value?.dog === "string" && dogBreed(value.dog) ? value.dog : "";
    return { caddie: value?.caddie === true, dog };
  } catch {
    return { caddie: false, dog: "" };
  }
}

export function setCompanions(next: Companions) {
  const dog = dogBreed(next.dog) ? next.dog : "";
  try { window.localStorage.setItem(KEY, JSON.stringify({ caddie: next.caddie === true, dog })); } catch { /* Ignore unavailable storage. */ }
  window.dispatchEvent(new Event(COMPANION_EVENT));
}
