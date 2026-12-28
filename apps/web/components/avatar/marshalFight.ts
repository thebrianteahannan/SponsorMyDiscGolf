import type { MarshalMove } from "@/lib/game/marshal";

type Move = "idle" | MarshalMove;
type Hold = { back: boolean; forward: boolean; down: boolean; block: boolean };
type Fighter = {
  hp: number; x: number; y: number; vy: number; move: Move; t: number; hit: boolean;
  stun: number; crouch: boolean; moving: boolean; guard: boolean; hold: Hold;
};

const LENGTH: Record<Move, number> = { idle: 0, jab: 0.32, kick: 0.5, block: 0.2, crouchPunch: 0.34, crouchKick: 0.46, jumpKick: 0.55 };
const HIT_AT: Record<Move, number> = { idle: 9, jab: 0.12, kick: 0.22, block: 9, crouchPunch: 0.13, crouchKick: 0.2, jumpKick: 0.18 };
const DAMAGE: Record<Move, number> = { idle: 0, jab: 11, kick: 15, block: 0, crouchPunch: 9, crouchKick: 13, jumpKick: 18 };
const FOE_DAMAGE: Record<Move, number> = { idle: 0, jab: 5, kick: 7, block: 0, crouchPunch: 4, crouchKick: 6, jumpKick: 8 };
/** Meters between the two bodies at which each move visibly connects. */
const REACH: Record<Move, number> = { idle: 0, jab: 0.96, kick: 1.15, block: 0, crouchPunch: 0.94, crouchKick: 1.1, jumpKick: 1.2 };
/** Meters between the fighters as they square up. */
export const START = 1.7;
const CLOSEST = 0.75;

export type Fight = {
  you: Fighter;
  foe: Fighter;
  clock: number;
  nextAi: number;
  over: null | "win" | "lose";
  note: string;
  hits: number;
};

const hold = (): Hold => ({ back: false, forward: false, down: false, block: false });
const fighter = (x: number): Fighter => ({ hp: 100, x, y: 0, vy: 0, move: "idle", t: 0, hit: false, stun: 0, crouch: false, moving: false, guard: false, hold: hold() });

export function createFight(): Fight {
  return { you: fighter(-START / 2), foe: fighter(START / 2), clock: 0, nextAi: 1.55, over: null, note: "", hits: 0 };
}

export function fightGap(fight: Fight) {
  return fight.foe.x - fight.you.x;
}

function start(f: Fighter, move: MarshalMove) {
  if (f.hp <= 0 || f.stun > 0 || (f.move !== "idle" && f.t < LENGTH[f.move] * 0.7)) return;
  f.move = move;
  f.t = 0;
  f.hit = false;
}

export function fightHold(fight: Fight, key: string, on: boolean) {
  if (fight.over) return;
  if (key === "back" || key === "forward" || key === "down" || key === "block") fight.you.hold[key] = on;
}

export function fightAct(fight: Fight, move: string) {
  if (fight.over) return;
  const you = fight.you;
  if (move === "jump" && you.y <= 0 && you.stun <= 0 && you.move === "idle") { you.vy = 5.6; you.y = 0.02; you.crouch = false; return; }
  if (move === "jab") start(you, you.y > 0.05 ? "jab" : you.hold.down ? "crouchPunch" : "jab");
  else if (move === "kick" || move === "jumpkick") {
    if (move === "jumpkick" && you.y <= 0 && you.stun <= 0) { you.vy = 5.2; you.y = 0.02; }
    start(you, you.y > 0.05 || move === "jumpkick" ? "jumpKick" : you.hold.down ? "crouchKick" : "kick");
  }
  else if (move === "block") fightHold(fight, "block", true);
}

function stepMove(f: Fighter, dt: number) {
  if (f.move === "idle") return;
  f.t += dt;
  if (f.t >= LENGTH[f.move]) { f.move = "idle"; f.t = 0; }
}

function separate(fight: Fight) {
  if (fightGap(fight) >= CLOSEST) return;
  if (fight.foe.move === "jumpKick") fight.foe.x = fight.you.x + CLOSEST;
  else fight.you.x = fight.foe.x - CLOSEST;
}

function drive(f: Fighter, dt: number, toward: 1 | -1) {
  f.stun = Math.max(0, f.stun - dt);
  if (f.y > 0 || f.vy > 0) {
    f.vy -= 17 * dt;
    f.y = Math.max(0, f.y + f.vy * dt);
    if (f.y === 0) f.vy = 0;
  }
  const grounded = f.y <= 0;
  f.crouch = grounded && f.hold.down && f.move === "idle" && f.stun <= 0;
  f.guard = grounded && !f.crouch && (f.hold.block || f.move === "block") && f.stun <= 0;
  const axis = (f.hold.forward ? toward : 0) + (f.hold.back ? -toward : 0);
  f.moving = grounded && !f.crouch && f.move === "idle" && f.stun <= 0 && axis !== 0;
  if (f.stun > 0) return;
  if (f.move === "jumpKick") f.x += toward * 2.8 * dt;
  else if (!grounded) f.x += axis * 1.7 * dt;
  else if (f.moving) f.x += axis * 2.5 * dt;
  f.x = Math.max(-3.3, Math.min(3.3, f.x));
}

function strike(att: Fighter, def: Fighter, gap: number, damage: Record<Move, number>) {
  if (att.hit || att.t < HIT_AT[att.move] || damage[att.move] === 0) return 0;
  att.hit = true;
  if (gap > REACH[att.move]) return -1;
  if (att.move === "jab" && def.crouch) return -1;
  if ((att.move === "kick" || att.move === "crouchKick") && def.y > 0.42) return -1;
  if (def.guard && att.move !== "crouchKick" && att.move !== "crouchPunch") return 0;
  def.hp = Math.max(0, def.hp - damage[att.move]);
  def.stun = 0.28;
  def.move = "idle";
  def.x += Math.sign(def.x - att.x || 1) * 0.22;
  return damage[att.move];
}

function think(fight: Fight) {
  const foe = fight.foe;
  const gap = fightGap(fight);
  foe.hold.back = false;
  foe.hold.forward = false;
  foe.hold.down = false;
  foe.hold.block = false;
  if (foe.stun > 0 || foe.move !== "idle") return;
  if (gap > 0.9) foe.hold.forward = true;
  if (fight.clock < fight.nextAi) return;
  fight.nextAi = fight.clock + 1.55 + Math.random() * 0.55;
  const threat = fight.you.move !== "idle" && HIT_AT[fight.you.move] < 8 && gap < 1.7;
  if (threat && Math.random() < 0.28) { foe.hold.block = true; return; }
  const roll = Math.random();
  if (gap > 1.5 && roll < 0.22) { foe.vy = 5.4; foe.y = 0.02; start(foe, "jumpKick"); return; }
  if (gap > REACH.kick) return;
  if (roll < 0.16) { foe.hold.down = true; start(foe, "crouchKick"); return; }
  start(foe, gap < REACH.jab && roll < 0.62 ? "jab" : "kick");
}

export function fightTick(fight: Fight, dt: number) {
  if (fight.over) return;
  fight.clock += dt;
  think(fight);
  drive(fight.you, dt, 1);
  drive(fight.foe, dt, -1);
  separate(fight);
  stepMove(fight.you, dt);
  stepMove(fight.foe, dt);
  const gap = fightGap(fight);
  const dealt = strike(fight.you, fight.foe, gap, DAMAGE);
  const taken = strike(fight.foe, fight.you, gap, FOE_DAMAGE);
  if (dealt > 0) { fight.hits += 1; fight.note = dealt >= 15 ? "Kick lands!" : "Punch lands!"; }
  else if (taken > 0) { fight.hits += 1; fight.note = "The marshal lands one!"; }
  else if (dealt === 0 && fight.you.hit && fight.foe.guard) fight.note = "Blocked!";
  else if (dealt < 0 && fight.you.hit) fight.note = gap > REACH[fight.you.move] ? "Too far!" : "Missed!";
  if (fight.foe.hp <= 0) { fight.over = "win"; fight.note = "The marshal drops. You win!"; }
  else if (fight.you.hp <= 0) { fight.over = "lose"; fight.note = "The marshal wins the fight."; }
  else if (fight.clock > 40) {
    fight.over = fight.you.hp >= fight.foe.hp ? "win" : "lose";
    fight.note = fight.over === "win" ? "You outlast the marshal. You win!" : "The marshal wins the fight.";
  }
}

export function fightPose(f: Fighter, _side: 1 | -1) {
  const u = f.move === "idle" ? 0 : Math.sin(Math.min(1, f.t / Math.max(0.01, LENGTH[f.move])) * Math.PI);
  const lift = f.y;
  const air = f.y > 0.05;
  if (f.hp <= 0) return { lean: -0.85, head: 0.35, drop: 0.62, lift: 0, walk: 0, right: [0.22, 0.05, 0.42] as [number, number, number], left: [-0.22, 0.02, 0.4] as [number, number, number], mix: 1 };
  if (f.stun > 0) return { lean: -0.28, head: 0.16, drop: 0.04, lift, walk: 0, right: [0.28, -0.08, 1.12] as [number, number, number], left: [-0.26, -0.04, 1.08] as [number, number, number], mix: 1 };
  if (f.guard) return { lean: -0.02, head: 0.02, drop: 0.08, lift, walk: 0, right: [0.14, 0.22, 1.48] as [number, number, number], left: [-0.14, 0.24, 1.46] as [number, number, number], mix: 1 };
  if (f.move === "jab" || f.move === "crouchPunch") return { lean: 0.16 * u, head: 0, drop: f.move === "crouchPunch" ? 0.42 : 0.04, lift, walk: 0, right: [0.02, 0.2 + 0.82 * u, 1.34] as [number, number, number], left: [-0.16, 0.22, 1.3] as [number, number, number], mix: 1 };
  if (f.move === "kick" || f.move === "crouchKick" || f.move === "jumpKick") return { lean: f.move === "jumpKick" ? -0.2 : -0.12, head: 0, drop: f.move === "crouchKick" ? 0.36 : 0, lift: lift + (f.move === "jumpKick" ? 0.08 : 0), walk: 0, kick: Math.min(1, u * 1.05), right: [0.18, 0.08, 1.08] as [number, number, number], left: [-0.2, 0.12, 1.14] as [number, number, number], mix: 1 };
  if (f.crouch) return { lean: 0.32, head: 0.1, drop: 0.5, lift: 0, walk: 0, right: [0.12, 0.3, 1.2] as [number, number, number], left: [-0.12, 0.2, 1.16] as [number, number, number], mix: 1 };
  return {
    lean: air ? 0.04 : 0.1, head: 0.02, drop: air ? 0 : 0.05, lift, walk: !air && f.moving ? 1 : 0,
    right: [0.1, 0.42, 1.36] as [number, number, number],
    left: [-0.12, 0.28, 1.3] as [number, number, number],
    mix: 1,
  };
}
