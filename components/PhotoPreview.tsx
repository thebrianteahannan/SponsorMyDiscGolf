"use client";

import { useState } from "react";

export default function PhotoPreview({ url, name }: { url: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!url.trim() || failed) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={name ? `${name} photo` : "Profile photo"}
      className="h-32 w-32 rounded-xl object-cover"
      onError={() => setFailed(true)}
    />
  );
}
