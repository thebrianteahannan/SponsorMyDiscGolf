"use client";

import { useState } from "react";
import type { RegistrationOptions as Options } from "@/lib/storage";
import { securityInput } from "@/lib/securityClient";

export function readRegistrationOptions(form: HTMLFormElement): Options {
  const data = new FormData(form);
  return {
    recovery: data.get("recovery") === "on",
    junior: data.get("junior") === "on",
    guardian: {
      name: String(data.get("guardianName") ?? ""),
      email: String(data.get("guardianEmail") ?? ""),
    },
  };
}

export default function RegistrationOptions({ division }: { division: string }) {
  const [junior, setJunior] = useState(false);
  const isJunior = junior || /^[MF]?J/i.test(division || "");
  return (
    <div className="space-y-3 border-t border-line pt-4 text-sm">
      <p className="text-muted">Any payment methods you add will appear publicly after an administrator approves them.</p>
      <label className="flex items-start gap-2">
        <input type="checkbox" name="junior" checked={isJunior} onChange={(event) => setJunior(event.target.checked)} className="mt-1" />
        This player is under 18
      </label>
      {isJunior ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Parent or guardian name<input name="guardianName" required className={securityInput} /></label>
          <label>Parent or guardian email<input name="guardianEmail" type="email" required className={securityInput} /></label>
          <p className="text-muted sm:col-span-2">Use the same guardian email as the contact email above. The guardian will control this account and its payments.</p>
        </div>
      ) : null}
      <label className="flex items-start gap-2">
        <input type="checkbox" name="recovery" className="mt-1" />
        Someone else claimed my PDGA profile. Submit this as an ownership dispute.
      </label>
    </div>
  );
}
