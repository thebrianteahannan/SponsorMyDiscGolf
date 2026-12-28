import * as THREE from "three";
import type { SceneState } from "./gameScene";

const KEY = "smdg-game-retriever";

/** Whether a disc retriever is packed in the bag. Sponsored retrievers are packed by default. */
export function hasRetriever(sponsor = "") {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved !== null) return saved === "1";
  } catch {
    // Fall back to the default when storage is unavailable.
  }
  return Boolean(sponsor);
}

export function setRetriever(packed: boolean) {
  try {
    window.localStorage.setItem(KEY, packed ? "1" : "0");
  } catch {
    // Ignore unavailable browser storage.
  }
}

export function drawRetriever(canvas: HTMLCanvasElement, sponsor: string) {
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#1d2b38";
  ctx.fillRect(0, 0, 128, 128);
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = "#c8ced4";
  ctx.fillRect(-50, -4, 80, 8);
  ctx.fillStyle = "#e0662f";
  ctx.fillRect(-58, -8, 44, 16);
  ctx.strokeStyle = "#c8ced4";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(38, -8, 10, Math.PI / 2, -Math.PI / 2, true);
  ctx.stroke();
  ctx.restore();
  if (sponsor) {
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(4, 92, 120, 30);
    ctx.fillStyle = "#17232e";
    ctx.font = "bold 18px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sponsor, 64, 108, 112);
  }
}

export function attachRetriever({ scene, canvas, getState }: { scene: THREE.Scene; canvas: HTMLCanvasElement; getState: () => SceneState }) {
  const parent = canvas.parentElement ?? document.body;
  const bag = scene.getObjectByName("disc-bag");

  const stick = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 10), new THREE.MeshStandardMaterial({ color: "#c8ced4", metalness: 0.6, roughness: 0.35 }));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), new THREE.MeshStandardMaterial({ color: "#e0662f", roughness: 0.7 }));
  grip.position.y = -0.25;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 14, Math.PI * 1.4), pole.material);
  hook.position.set(0.05, 0.38, 0);
  hook.rotation.z = Math.PI;
  stick.add(pole, grip, hook);
  stick.position.set(-0.27, 0.27, -0.06);
  stick.scale.setScalar(0.6);
  stick.rotation.z = 0.08;
  stick.visible = false;
  bag?.add(stick);

  const item = document.createElement("button");
  item.type = "button";
  item.setAttribute("data-retriever-item", "");
  item.className = "mt-2 flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[#e0662f]/70 px-2 py-1.5 text-left text-xs text-ink hover:border-[#f39a6f] focus-visible:outline-2 focus-visible:outline-neon";
  const icon = document.createElement("canvas");
  icon.className = "h-9 w-9 shrink-0 rounded-md";
  icon.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  const title = document.createElement("span");
  title.className = "block font-semibold";
  const detail = document.createElement("span");
  detail.className = "block text-[11px] text-muted";
  text.append(title, detail);
  item.append(icon, text);
  parent.querySelector("[data-disc-bag-panel]")?.appendChild(item);

  let sponsor: string | null = null;
  let packed = false;
  function refresh() {
    packed = hasRetriever(sponsor ?? "");
    stick.visible = packed;
    title.textContent = packed ? "Disc retriever packed ✓" : "Pack a disc retriever";
    const hint = packed ? "Poke stuck discs out of trees · Tap to unpack" : "A telescoping stick for discs stuck in trees";
    detail.textContent = sponsor ? `Sponsored by ${sponsor} · ${hint}` : hint;
    item.setAttribute("aria-pressed", String(packed));
  }
  const toggle = () => {
    setRetriever(!packed);
    refresh();
  };
  item.addEventListener("click", toggle);

  return {
    render() {
      const next = getState().avatar?.retrieverSponsor ?? "";
      if (next === sponsor) return;
      sponsor = next;
      drawRetriever(icon, next);
      refresh();
    },
    dispose() {
      item.removeEventListener("click", toggle);
      item.remove();
      bag?.remove(stick);
      pole.geometry.dispose(); grip.geometry.dispose(); hook.geometry.dispose();
      pole.material.dispose(); grip.material.dispose();
    },
  };
}
