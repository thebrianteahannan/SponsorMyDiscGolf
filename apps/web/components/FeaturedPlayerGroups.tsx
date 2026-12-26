import FeaturedPlayerCard from "@/components/FeaturedPlayerCard";
import type { FeaturedPlayer, FeaturedResponse } from "@/lib/featuredTypes";

function PlayerGrid({ players }: { players: FeaturedPlayer[] }) {
  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      {players.map((player, index) => (
        <FeaturedPlayerCard key={player.pdgaNumber} player={player} rank={index + 1} />
      ))}
    </div>
  );
}

export default function FeaturedPlayerGroups({ data }: { data: Pick<FeaturedResponse, "players" | "groups"> }) {
  if (!data.groups) {
    return data.players.length ? (
      <PlayerGrid players={data.players} />
    ) : (
      <p className="mt-8 rounded-2xl border border-line bg-card p-6 text-muted">No featured players for this selection.</p>
    );
  }

  return (
    <>
      {(["pro", "amateur"] as const).map((category) => (
        <section key={category} className="mt-8">
          <h3 className="font-display text-2xl text-ink">
            {category === "pro" ? "Top 5 pros" : "Top 5 amateurs"}
          </h3>
          {data.groups![category].length ? (
            <PlayerGrid players={data.groups![category]} />
          ) : (
            <p className="mt-4 rounded-2xl border border-line bg-card p-6 text-muted">
              No featured {category === "pro" ? "pros" : "amateurs"} for this selection.
            </p>
          )}
        </section>
      ))}
    </>
  );
}
