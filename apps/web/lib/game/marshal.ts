export type MarshalPhase = "intro" | "choose" | "accept" | "stare" | "kiss" | "fight" | "lose" | "finishPick" | "finish" | "leave";
export type MarshalChoice = "accept" | "stare" | "fight" | "kiss";
export type MarshalMove = "jab" | "kick" | "block" | "crouchPunch" | "crouchKick" | "jumpKick";
export type MarshalFinish = "slam" | "tiny" | "pose";

export type MarshalHud = {
  phase: MarshalPhase;
  line: string;
  you: number;
  foe: number;
  cleared: boolean;
  /** The player is on the right of the screen, so forward is left. */
  flip?: boolean;
};

export const MARSHAL_CHOICES: { id: MarshalChoice; label: string }[] = [
  { id: "accept", label: "Take the penalty" },
  { id: "stare", label: "Stare them down" },
  { id: "fight", label: "Fight" },
  { id: "kiss", label: "Kiss them" },
];

export const MARSHAL_FINISHES: { id: MarshalFinish; label: string }[] = [
  { id: "slam", label: "Chain Slam" },
  { id: "tiny", label: "Pocket Putter" },
  { id: "pose", label: "Victory Pose" },
];

export function marshalLine(phase: MarshalPhase, detail = "") {
  if (detail) return detail;
  if (phase === "intro") return "Marshal: Time's up. I'm calling a one-stroke penalty.";
  if (phase === "choose") return "Marshal: Well? What are you going to do?";
  if (phase === "accept") return "You: Fine. Write it up.";
  if (phase === "stare") return "You: I'm not backing up.";
  if (phase === "kiss") return "Marshal: That does not change the call.";
  if (phase === "fight") return "Fight! Move in, punch, kick, jump, or crouch.";
  if (phase === "lose") return "Marshal: Nice try. The penalty stands.";
  if (phase === "finishPick") return "You won. Pick a finisher, or walk away.";
  if (phase === "finish") return "The marshal is down. No penalty.";
  return "Marshal: Just throw the disc.";
}
