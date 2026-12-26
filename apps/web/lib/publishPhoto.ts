import type { BacklogPlayer } from "@/lib/playerBacklog";
import { isPdgaPhoto, sameSocial, validPhotoChoice, type PhotoChoice } from "@/lib/playerPhoto";
import { lookupSocialPhoto } from "@/lib/socialLookup";
import type { PlayerProfile } from "@/lib/types";

export async function resolvePublishedPhoto(
  profile: PlayerProfile,
  current: BacklogPlayer | null,
  userId?: string,
): Promise<{ photoUrl: string; photoChoice: PhotoChoice | null }> {
  const owner = userId || current?.userId;
  const previous = validPhotoChoice(current?.photoChoice, current?.socials, current?.userId);
  let choice = validPhotoChoice(previous, profile.socials, owner);

  if (userId && profile.photoChoice !== undefined) {
    const requested = profile.photoChoice;
    if (!requested) {
      choice = undefined;
    } else if (requested.source === "manual") {
      choice = validPhotoChoice(requested, profile.socials, userId);
    } else if (
      requested.source === "social" &&
      requested.network &&
      ["facebook", "instagram", "youtube", "tiktok"].includes(requested.network) &&
      sameSocial(requested.socialUrl, profile.socials?.[requested.network])
    ) {
      if (
        previous?.source === "social" &&
        previous.network === requested.network &&
        sameSocial(previous.socialUrl, requested.socialUrl)
      ) {
        choice = previous;
      } else {
        const pdga = isPdgaPhoto(profile.photoUrl) || isPdgaPhoto(current?.photoUrl);
        let photoUrl = "";
        if (!pdga) {
          try {
            photoUrl = await lookupSocialPhoto(requested.network, profile.socials[requested.network]);
          } catch {
            photoUrl = "";
          }
        }
        choice = photoUrl
          ? { source: "social", photoUrl, network: requested.network, socialUrl: profile.socials[requested.network], confirmedBy: userId }
          : undefined;
      }
    } else {
      choice = undefined;
    }
  }

  const pdga = isPdgaPhoto(profile.photoUrl)
    ? profile.photoUrl
    : isPdgaPhoto(current?.photoUrl)
      ? current?.photoUrl
      : "";
  return { photoUrl: pdga || choice?.photoUrl || "", photoChoice: choice ?? null };
}
