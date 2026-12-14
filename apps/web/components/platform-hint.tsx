"use client";

import { useEffect } from "react";
import { detectPlatform } from "@/lib/detect-platform";

/** Marks the download row that matches the visitor's computer. */
export function PlatformHint() {
  useEffect(() => {
    void detectPlatform().then((key) => {
      if (key) document.querySelector(`[data-platform="${key}"]`)?.setAttribute("data-recommended", "");
    });
  }, []);
  return null;
}
