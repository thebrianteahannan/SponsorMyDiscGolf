"use client";

import { use } from "react";
import { browser } from "react-dom";

export function useBrowserStorage() {
  use(browser("Player data is stored in localStorage."));
}
