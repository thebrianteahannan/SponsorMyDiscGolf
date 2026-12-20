"use client";

import type { ReactNode } from "react";

export default function FormField({
  label,
  value,
  onChange,
  onBlur,
  type = "text",
  trailing,
  readOnly = false,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: string;
  trailing?: ReactNode;
  readOnly?: boolean;
  required?: boolean;
}) {
  return (
    <label className="block text-sm capitalize">
      {label}
      <span className="relative mt-1 block">
        <input
          type={type}
          readOnly={readOnly}
          required={required}
          className={`w-full rounded-lg border border-line bg-inset px-3 py-2 ${trailing ? "pr-36" : ""}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
        {trailing ? (
          <span className="absolute inset-y-0 right-2 flex items-center">{trailing}</span>
        ) : null}
      </span>
    </label>
  );
}
