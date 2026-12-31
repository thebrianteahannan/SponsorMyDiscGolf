"use client";

import { createContext } from "react";

export const AutoPilotContext = createContext<{ on: boolean; setOn: (on: boolean) => void } | null>(null);
