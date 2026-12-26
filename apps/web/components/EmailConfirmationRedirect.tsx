"use client";

import { useEffect } from "react";

export default function EmailConfirmationRedirect() {
  useEffect(() => {
    if (window.location.pathname === "/verify-email") return;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("access_token") && ["signup", "email"].includes(hash.get("type") || "")) {
      window.location.replace(`/verify-email${window.location.hash}`);
    }
  }, []);
  return null;
}
