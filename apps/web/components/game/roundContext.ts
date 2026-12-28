"use client";

import { createContext } from "react";
import type { CourseRound } from "@/lib/game/rounds";

export const CourseRoundContext = createContext<{ round: CourseRound; next: (strokes: number) => void; restart: () => void; leave?: () => void } | null>(null);
