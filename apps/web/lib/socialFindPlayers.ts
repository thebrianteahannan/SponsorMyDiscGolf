import { supabaseRest } from "@/lib/supabaseRest";
import type { SocialFollowers, SocialLinks } from "@/lib/types";

export type PlayerRow = {
  pdga_number: string;
  slug: string;
  name: string | null;
  hometown: string | null;
  division: string | null;
  socials: SocialLinks | null;
  socialFollowers: SocialFollowers | null;
};

export type PlayerRef = {
  pdgaNumber: string;
  name: string;
  slug: string;
  pro?: boolean;
};

const PLAYER_SELECT =
  "pdga_number,slug,name:data->>name,hometown:data->>hometown,division:data->>division,socials:data->socials,socialFollowers:data->socialFollowers";

export function playerRef(row: PlayerRow): PlayerRef {
  return {
    pdgaNumber: row.pdga_number,
    name: row.name ?? "",
    slug: row.slug,
    pro: row.division === "MPO" || row.division === "FPO",
  };
}

export async function loadPlayers(divisions: string[], offset: number, limit: number) {
  const query = (start: number) =>
    supabaseRest<PlayerRow[]>(
      `/rest/v1/players?select=${PLAYER_SELECT}&data->>division=in.(${divisions.join(",")})&order=data->rating.desc.nullslast,pdga_number.asc&limit=${limit}&offset=${start}`,
    );
  const rows = await query(offset);
  if (rows.length || offset === 0) return { rows, offset };
  return { rows: await query(0), offset: 0 };
}

export async function loadSavedPlayers() {
  const rows: PlayerRow[] = [];
  const filter =
    'or=(data->socials->>instagram.neq."",data->socials->>youtube.neq."",data->socials->>facebook.neq."",data->socials->>tiktok.neq."")';
  for (let offset = 0; ; offset += 1000) {
    const page = await supabaseRest<PlayerRow[]>(
      `/rest/v1/players?select=${PLAYER_SELECT}&${filter}&order=pdga_number.asc&limit=1000&offset=${offset}`,
    );
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

