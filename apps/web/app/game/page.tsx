import type { Metadata } from "next";
import DiscGolfGame from "@/components/game/DiscGolfGame";

export const metadata: Metadata = {
  title: "Disc Golf Game | Sponsor My Disc Golf",
  description: "Play a disc golf hole, create your own hole, or choose a course.",
};

export default function GamePage() {
  return <DiscGolfGame />;
}
