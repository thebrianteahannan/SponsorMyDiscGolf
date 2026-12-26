import { Suspense } from "react";
import AdminSocialFinds from "@/components/AdminSocialFinds";
import PageFallback from "@/components/PageFallback";

export default function AdminSocialsPage() {
  return (
    <Suspense fallback={<PageFallback label="Loading social finds…" />}>
      <AdminSocialFinds />
    </Suspense>
  );
}
