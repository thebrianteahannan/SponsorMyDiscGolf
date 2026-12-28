export type Track = { id: string; title: string; artist?: string; src: string; local?: boolean };
type RadioState = { tracks: Track[]; index: number; playing: boolean; volume: number; loaded: boolean; error: string };

let state: RadioState = { tracks: [], index: 0, playing: false, volume: 0.5, loaded: false, error: "" };
const listeners = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let loading: Promise<void> | null = null;
let pauseTimer = 0;

function set(patch: Partial<RadioState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const subscribeRadio = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const radioState = () => state;
const SERVER: RadioState = state;
export const serverRadio = () => SERVER;

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("smdg-radio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("tracks", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const req = run(d.transaction("tracks", mode).objectStore("tracks"));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
type Saved = { id: string; title: string; file: Blob };
const fromSaved = (s: Saved): Track => ({ id: s.id, title: s.title, src: URL.createObjectURL(s.file), local: true });

export function loadRadio() {
  loading ??= (async () => {
    let volume = 0.5;
    try { const v = Number(localStorage.getItem("smdg-radio-volume") ?? 0.5); if (v >= 0 && v <= 1) volume = v; } catch { /* Ignore. */ }
    const station: Track[] = await fetch("/radio/playlist.json").then((r) => r.ok ? r.json() : []).then((list: unknown) =>
      (Array.isArray(list) ? list : []).filter((t) => t && typeof t.file === "string").map((t, i) => ({
        id: `station-${i}`, title: String(t.title || t.file), artist: t.artist ? String(t.artist) : undefined,
        src: /^(https?:)?\//.test(t.file) ? t.file : `/radio/${encodeURIComponent(t.file)}`,
      }))).catch(() => []);
    const saved = await store<Saved[]>("readonly", (s) => s.getAll()).catch(() => []);
    set({ tracks: [...station, ...saved.map(fromSaved)], volume, loaded: true });
  })();
  return loading;
}

function player() {
  if (!audio) {
    audio = new Audio();
    audio.volume = state.volume;
    audio.addEventListener("ended", () => playTrack(state.index + 1));
    audio.addEventListener("error", () => set({ playing: false, error: "That track couldn't be played." }));
  }
  return audio;
}

export function playTrack(index: number) {
  const count = state.tracks.length;
  if (!count) return;
  const i = ((index % count) + count) % count;
  const a = player();
  a.src = state.tracks[i].src;
  set({ index: i, playing: true, error: "" });
  void a.play().catch(() => set({ playing: false }));
}

export function toggleRadio() {
  if (!state.tracks.length) return;
  const a = player();
  if (state.playing) { a.pause(); set({ playing: false }); return; }
  if (!a.getAttribute("src")) { playTrack(state.index); return; }
  set({ playing: true, error: "" });
  void a.play().catch(() => set({ playing: false }));
}

export function setRadioVolume(volume: number) {
  if (audio) audio.volume = volume;
  try { localStorage.setItem("smdg-radio-volume", String(volume)); } catch { /* Ignore. */ }
  set({ volume });
}

export async function addTracks(files: FileList | File[]) {
  const added: Track[] = [];
  for (const file of Array.from(files)) {
    if (!file.type.startsWith("audio/") && !/\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(file.name)) continue;
    const saved = { id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`, title: file.name.replace(/\.[^.]+$/, ""), file };
    await store("readwrite", (s) => s.put(saved)).catch(() => undefined);
    added.push(fromSaved(saved));
  }
  if (!added.length) { set({ error: "Choose an audio file such as MP3, M4A, or WAV." }); return; }
  const first = state.tracks.length;
  set({ tracks: [...state.tracks, ...added], error: "" });
  if (!state.playing) playTrack(first);
}

export function removeTrack(id: string) {
  const at = state.tracks.findIndex((t) => t.id === id);
  if (at < 0) return;
  const current = at === state.index;
  if (current && audio) { audio.pause(); audio.removeAttribute("src"); }
  URL.revokeObjectURL(state.tracks[at].src);
  void store("readwrite", (s) => s.delete(id)).catch(() => undefined);
  const tracks = state.tracks.filter((t) => t.id !== id);
  set({ tracks, index: Math.max(0, Math.min(tracks.length - 1, at < state.index ? state.index - 1 : state.index)), playing: current ? false : state.playing });
}

/** Keeps the radio playing between holes and pauses it after leaving the game. */
export function holdRadio() {
  window.clearTimeout(pauseTimer);
  void loadRadio();
  return () => {
    const check = () => {
      if (!audio || !state.playing) return;
      if (window.location.pathname.startsWith("/game")) { pauseTimer = window.setTimeout(check, 1000); return; }
      audio.pause();
      set({ playing: false });
    };
    pauseTimer = window.setTimeout(check, 1000);
  };
}
