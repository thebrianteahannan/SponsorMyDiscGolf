"use client";

import { useEffect, useRef, useState } from "react";

type ProfileSection = {
  id: string;
  label: string;
  element: HTMLElement;
};

function findSections(root: HTMLElement): ProfileSection[] {
  const sections: ProfileSection[] = [];
  const seen = new Set<string>();
  root.querySelectorAll<HTMLElement>("h2, [data-profile-section]").forEach((heading) => {
    if (heading.closest("dialog, nav")) return;
    const label = heading.dataset.profileSection || heading.textContent?.trim() || "";
    if (!label) return;
    const id = heading.closest<HTMLElement>("[id]")?.id || `profile-section-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    const element = heading.dataset.profileSection
      ? heading
      : heading.closest<HTMLElement>("section, details") ?? heading;
    if (!element.getClientRects().length || seen.has(label)) return;
    seen.add(label);
    sections.push({ id, label, element });
  });
  return sections;
}

export default function ProfileSectionNav() {
  const nav = useRef<HTMLElement>(null);
  const [sections, setSections] = useState<ProfileSection[]>([]);

  useEffect(() => {
    const root = nav.current?.parentElement;
    if (!root) return;
    const update = () => {
      const next = findSections(root);
      setSections((current) =>
        current.length === next.length &&
        current.every((section, index) =>
          section.label === next[index].label &&
          section.id === next[index].id &&
          section.element === next[index].element)
          ? current
          : next,
      );
    };
    update();
    const observer = new MutationObserver((records) => {
      if (records.some((record) => !nav.current?.contains(record.target))) update();
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, []);

  function goTo(section: ProfileSection) {
    const element = section.element;
    if (element instanceof HTMLDetailsElement) element.open = true;
    const headerHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 0;
    const top = window.scrollY + element.getBoundingClientRect().top - headerHeight - 16;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion ? "auto" : "smooth" });
    if (!element.hasAttribute("tabindex")) {
      element.setAttribute("tabindex", "-1");
      element.addEventListener("blur", () => element.removeAttribute("tabindex"), { once: true });
    }
    element.focus({ preventScroll: true });
  }

  return (
    <nav ref={nav} aria-label="Profile sections" className="mx-auto max-w-3xl px-4 pt-8 sm:px-6">
      <div className="rounded-2xl border border-line bg-card p-4">
        <p className="mb-3 font-sport text-sm font-bold uppercase tracking-[0.12em] text-muted">Jump to a section</p>
        <ul className="flex flex-wrap gap-2">
          {sections.map((section) => (
            <li key={section.label}>
              <a
                href={`#${section.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  goTo(section);
                }}
                className="inline-block rounded-full border border-line px-3 py-1.5 text-sm text-ink hover:border-neon hover:text-neon focus-visible:outline-2 focus-visible:outline-neon"
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
