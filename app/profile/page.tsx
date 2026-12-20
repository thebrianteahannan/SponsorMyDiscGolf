import { Suspense } from "react";
import ProfileDashboard from "@/components/ProfileDashboard";
import PageFallback from "@/components/PageFallback";

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageFallback label="Loading profile…" />}>
      <ProfileDashboard />
    </Suspense>
  );
}
