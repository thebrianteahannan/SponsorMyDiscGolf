import type { MarshalMove } from "@/lib/game/marshal";

type Move = "idle" | MarshalMove;
type Fighter = { hp: number; move: Move; t: number; hit: boolean };

const LENGTH: Record<Move, number> = { idle: 0, jab: 0.38, kick: 0.58, block: 0.46 };
const HIT_AT: Record<Move, number> = { idle: 9, jab: 0.14, kick: 0.26, block: 9 };
const DAMAGE: Record<Move, number> = { idle: 0, jab: 18, kick: 28, block: 0 };
const FOE_DAMAGE: Record<Move, number> = { idle: 0, jab: 9, kick: 13, block: 0 };

export type Fight = {
  you: Fighter;
  foe: Fighter;
  clock: number;
  nextAi: number;
  over: null | "win" | "lose";
  note: string;
  hits: number;
};

const fighter = (): Fighter => ({ hp: 100, move: "idle", t: 0, hit: false });

export function createFight(): Fight {
  return { you: fighter(), foe: fighter(), clock: 0, nextAi: 0.7, over: null, note: "", hits: 0 };
}

function start(f: Fighter, move: MarshalMove) {
  if (f.hp <= 0 || (f.move !== "idle" && f.t < LENGTH[f.move] * 0.72)) return;
  f.move = move;
  f.t = 0;
  f.hit = false;
}

export function fightAct(fight: Fight, move: string) {
  if (fight.over || (move !== "jab" && move !== "kick" && move !== "block")) return;
  start(fight.you, move);
}

function step(f: Fighter, dt: number) {
  if (f.move === "idle") return;
  f.t += dt;
  if (f.t >= LENGTH[f.move]) { f.move = "idle"; f.t = 0; }
}

function strike(att: Fighter, def: Fighter, damage: Record<Move, number>) {
  if (att.hit || att.t < HIT_AT[att.move] || damage[att.move] === 0) return 0;
  att.hit = true;
  if (def.move === "block" && def.t < LENGTH.block) return 0;
  def.hp = Math.max(0, def.hp - damage[att.move]);
  return damage[att.move];
}

export function fightTick(fight: Fight, dt: number) {
  if (fight.over) return;
  fight.clock += dt;
  step(fight.you, dt);
  step(fight.foe, dt);
  if (fight.foe.move === "idle" && fight.clock >= fight.nextAi) {
    const incoming = fight.you.move === "jab" || fight.you.move === "kick";
    const roll = Math.random();
    start(fight.foe, incoming && roll < 0.22 ? "block" : roll < 0.7 ? "jab" : "kick");
    fight.nextAi = fight.clock + 1.05 + Math.random() * 0.4;
  }
  const dealt = strike(fight.you, fight.foe, DAMAGE);
  const taken = strike(fight.foe, fight.you, FOE_DAMAGE);
  if (dealt) { fight.hits += 1; fight.note = dealt > 18 ? "You land a kick!" : "You land a jab!"; }
  else if (taken) { fight.hits += 1; fight.note = "The marshal tags you!"; }
  else if ((fight.you.move === "jab" || fight.you.move === "kick") && fight.you.hit && fight.foe.move === "block") fight.note = "Blocked!";
  if (fight.foe.hp <= 0) { fight.over = "win"; fight.note = "The marshal drops. You win!"; }
  else if (fight.you.hp <= 0) { fight.over = "lose"; fight.note = "The marshal wins the fight."; }
  else if (fight.clock > 22) {
    fight.over = fight.you.hp >= fight.foe.hp ? "win" : "lose";
    fight.note = fight.over === "win" ? "You outlast the marshal. You win!" : "The marshal wins the fight.";
  }
}

export function fightPose(f: Fighter, side: 1 | -1) {
  const u = f.move === "idle" ? 0 : Math.sin(Math.min(1, f.t / Math.max(0.01, LENGTH[f.move])) * Math.PI);
  if (f.hp <= 0) return { lean: -0.7, head: 0.3, drop: 0.55, right: [0.2, 0.1, 0.4] as [number, number, number], left: [-0.2, 0.05, 0.38] as [number, number, number], mix: 1 };
  if (f.move === "block") return { lean: -0.04, head: 0.02, right: [0.16, 0.28, 1.42] as [number, number, number], left: [-0.16, 0.28, 1.4] as [number, number, number], mix: 1 };
  if (f.move === "jab") return { lean: 0.12 * u, head: 0, right: [0.08, 0.18 + 0.55 * u, 1.28] as [number, number, number], left: [-0.18, 0.16, 1.22] as [number, number, number], mix: 1 };
  if (f.move === "kick") return { lean: -0.08, head: 0, kick: u, right: [0.2, 0.1, 1.05] as [number, number, number], left: [-0.22, 0.12, 1.1] as [number, number, number], mix: 1 };
  return {
    lean: 0.06, head: 0.02,
    right: [0.14 * side, 0.2, 1.18] as [number, number, number],
    left: [-0.16 * side, 0.18, 1.14] as [number, number, number],
    mix: 1,
  };
}
