"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { parseAvatar, shirtPrintFor, type Avatar } from "@/lib/game/avatar";
import { securityRequest } from "@/lib/securityClient";
import { getCurrentUser } from "@/lib/storage";

const GUEST = "smdg-avatar-guest";

function readLocal(key: string): Avatar | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? parseAvatar(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export default function useAvatar() {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [shirtName, setShirtName] = useState("");
  const [shirtSponsor, setShirtSponsor] = useState("");
  const [sandbagSponsor, setSandbagSponsor] = useState("");
  const [retrieverSponsor, setRetrieverSponsor] = useState("");

  useEffect(() => {
    const sync = () => {
      const print = shirtPrintFor(getCurrentUser()?.profile);
      setShirtName(print.shirtName);
      setShirtSponsor(print.shirtSponsor);
      setSandbagSponsor(print.sandbagSponsor ?? "");
      setRetrieverSponsor(print.retrieverSponsor ?? "");
    };
    void Promise.resolve().then(sync);
    const events = ["focus", "storage", "smdg-user"];
    events.forEach((e) => window.addEventListener(e, sync));
    return () => events.forEach((e) => window.removeEventListener(e, sync));
  }, []);
  const shirtPrint = useMemo(() => ({ shirtName, shirtSponsor, sandbagSponsor, retrieverSponsor }), [shirtName, shirtSponsor, sandbagSponsor, retrieverSponsor]);

  useEffect(() => {
    let active = true;
    let previous: string | undefined;
    const load = () => {
      const id = getCurrentUser()?.id ?? "";
      if (id === previous) return;
      previous = id;
      setUserId(id || null);
      setLoaded(false);
      setError("");
      setAvatar(null);
      if (!id) {
        setAvatar(readLocal(GUEST));
        setLoaded(true);
        return;
      }
      void securityRequest<{ avatar: Avatar | null }>("/api/game/avatar")
        .then((data) => {
          if (active && previous === id) setAvatar(parseAvatar(data.avatar));
        })
        .catch(() => {
          if (active && previous === id) setError("Could not load your saved avatar.");
        })
        .finally(() => {
          if (active && previous === id) setLoaded(true);
        });
    };
    void Promise.resolve().then(() => {
      if (active) load();
    });
    window.addEventListener("focus", load);
    window.addEventListener("storage", load);
    window.addEventListener("smdg-user", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", load);
      window.removeEventListener("smdg-user", load);
    };
  }, []);

  const save = useCallback(async (next: Avatar) => {
    const current = getCurrentUser()?.id ?? null;
    if (current !== userId) throw new Error("Your login changed. Reload the page and try again.");
    if (current) {
      const data = await securityRequest<{ avatar: Avatar }>("/api/game/avatar", { avatar: next });
      setAvatar(data.avatar);
    } else {
      try {
        window.localStorage.setItem(GUEST, JSON.stringify(next));
      } catch {
        throw new Error("Could not save your avatar in this browser.");
      }
      setAvatar(next);
    }
    setError("");
  }, [userId]);

  return { avatar, save, userId, loaded, error, shirtPrint };
}
