import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";
import PageFallback from "@/components/PageFallback";

export default function LoginPage() {
  return (
    <Suspense fallback={<PageFallback label="Loading login…" />}>
      <LoginForm />
    </Suspense>
  );
}
