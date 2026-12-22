import { beginBacklogJob, finishBacklogJob, getEnrichStatus, setBacklogProgress } from "@/lib/enrichBacklog";
import { listYearEvents, playersFromEvent, type LivePlayer } from "@/lib/pdgaLive";
import { listBacklogPlayers, writeQuickPlayers, type BacklogPlayer } from "@/lib/playerBacklog";
import { stateFromHometown } from "@/lib/usStates";

const YEAR = 2026;

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function mergeQuickPlayer(current: BacklogPlayer | undefined, incoming: LivePlayer, events: number): BacklogPlayer {
  const now = new Date().toISOString();
  if (current?.complete) {
    return {
      ...current,
      tournamentsPlayedThisYear: Math.max(current.tournamentsPlayedThisYear ?? 0, events),
      updatedAt: now,
    };
  }
  const name = current?.name || incoming.name;
  return {
    pdgaNumber: incoming.pdgaNumber,
    slug: current?.slug || `${slugify(name) || "player"}-${incoming.pdgaNumber}`,
    name,
    hometown: current?.hometown || incoming.hometown,
    rating: current?.rating || incoming.rating,
    division: current?.division || incoming.division,
    tournamentsPlayedThisYear: Math.max(current?.tournamentsPlayedThisYear ?? 0, events),
    upcomingTournaments: current?.upcomingTournaments ?? [],
    pastTournaments: current?.pastTournaments ?? [],
    complete: Boolean(current?.complete),
    hasProfile: current?.hasProfile,
    socials: current?.socials,
    socialFollowers: current?.socialFollowers,
    socialsSearched: current?.socialsSearched,
    paymentMethods: current?.paymentMethods,
    featured: current?.featured,
    userId: current?.userId,
    contactEmail: current?.contactEmail,
    photoUrl: current?.photoUrl,
    bio: current?.bio,
    updatedAt: now,
  };
}

export async function startQuickLoad2026() {
  if (getEnrichStatus().running) return getEnrichStatus();
  beginBacklogJob("Listing 2026 tournaments…");

  void (async () => {
    try {
      const events = await listYearEvents(YEAR, (count) => {
        setBacklogProgress({ message: `Listing 2026 tournaments… ${count} found.` });
      });
      const existing = new Map((await listBacklogPlayers()).map((player) => [player.pdgaNumber, player]));
      const seen = new Map<string, LivePlayer & { events: number }>();
      const pending: BacklogPlayer[] = [];
      let saved = 0;
      let done = 0;
      setBacklogProgress({ total: events.length, message: `Found ${events.length} tournaments from ${YEAR}.` });

      const flush = async () => {
        if (!pending.length) return;
        await writeQuickPlayers(pending.splice(0, pending.length));
      };

      let index = 0;
      async function readNext() {
        while (index < events.length) {
          const tournId = events[index];
          index += 1;
          try {
            const players = await playersFromEvent(tournId);
            for (const player of players) {
              if (!stateFromHometown(player.hometown)) continue;
              const currentSeen = seen.get(player.pdgaNumber);
              if (currentSeen) {
                currentSeen.events += 1;
                if (!currentSeen.rating && player.rating) currentSeen.rating = player.rating;
                if (!currentSeen.hometown && player.hometown) currentSeen.hometown = player.hometown;
                continue;
              }
              seen.set(player.pdgaNumber, { ...player, events: 1 });
              if (!existing.has(player.pdgaNumber)) saved += 1;
              pending.push(mergeQuickPlayer(existing.get(player.pdgaNumber), player, 1));
            }
            await flush();
          } catch (error) {
            setBacklogProgress({
              message: error instanceof Error ? error.message : "Could not read that tournament.",
            });
          }
          done += 1;
          setBacklogProgress({
            done,
            current: `Tournament ${tournId}`,
            message: `Saved ${saved} new US players from ${YEAR} results.`,
          });
        }
      }
      await readNext();

      await flush();
      setBacklogProgress({ message: "Updating 2026 tournament counts…" });
      const counted = [...seen.values()].map((player) =>
        mergeQuickPlayer(existing.get(player.pdgaNumber), player, player.events),
      );
      await writeQuickPlayers(counted);
      finishBacklogJob(`Quick load finished. ${saved} new players saved from ${YEAR} tournaments.`);
    } catch (error) {
      finishBacklogJob(error instanceof Error ? error.message : "Quick load failed.");
    }
  })();

  return getEnrichStatus();
}
