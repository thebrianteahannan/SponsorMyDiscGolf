export const MARSHAL_DURATION = 9;

export function marshalLine(t: number) {
  if (t < 2.4) return "Marshal: Time's up! That's a one-stroke penalty.";
  if (t < 3.8) return "You: Oh, you've got to be kidding me…";
  if (t < 6.6) return "You: Give me another penalty. I dare you!";
  return "Marshal: Just throw the disc, pal.";
}
