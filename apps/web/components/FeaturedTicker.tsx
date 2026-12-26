"use client";

import { useEffect, useState } from "react";
import FeaturedPlayerCard from "@/components/FeaturedPlayerCard";
import type { FeaturedResponse } from "@/lib/featuredTypes";

export default function FeaturedTicker({ data }: { data: Pick<FeaturedResponse, "players" | "groups"> }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  const players = data.groups
    ? Array.from({ length: Math.max(data.groups.pro.length, data.groups.amateur.length) }).flatMap((_, rank) =>
        [data.groups!.pro[rank], data.groups!.amateur[rank]]
          .filter((player) => Boolean(player))
          .map((player) => ({ player, rank: rank + 1 })),
      )
    : data.players.map((player, rank) => ({ player, rank: rank + 1 }));

  useEffect(() => {
    if (players.length < 2 || hovered || focused) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % players.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [players.length, hovered, focused]);

  if (!players.length) return null;
  const active = index % players.length;

  return (
    <div
      className="grid -mt-1 overflow-hidden rounded-2xl pt-1"
      aria-roledescription="carousel"
      aria-label="Featured players"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      {players.map(({ player, rank }, position) => (
        <div
          key={player.pdgaNumber}
          className={`col-start-1 row-start-1 transition-all duration-500 motion-reduce:transition-none [&>a]:h-full ${
            position === active
              ? "translate-y-0 opacity-100"
              : "pointer-events-none invisible translate-y-3 opacity-0"
          }`}
          aria-hidden={position !== active}
          inert={position !== active}
        >
          <FeaturedPlayerCard player={player} rank={rank} />
        </div>
      ))}
    </div>
  );
}
