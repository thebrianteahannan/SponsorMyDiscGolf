import type { Metadata } from "next";
import SponsorPortal from "@/components/sponsors/SponsorPortal";

export const metadata: Metadata = {
  title: "Advertise | Sponsor My Disc Golf",
  description: "Create a sponsor account and advertise in Virtual Disc Golf.",
};

export default function SponsorsPage() {
  return <SponsorPortal />;
}
