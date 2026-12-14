"use client";

import { useEffect, useState } from "react";
import { IconDownload } from "@/components/icons";
import { detectPlatform } from "@/lib/detect-platform";
import type { PlatformKey } from "@/lib/releases";

export type PrimaryAsset = { url: string; format: string; size: string };

/**
 * The main download button. It starts as a link to the downloads list and,
 * once the visitor's system is known, becomes a direct link to the installer.
 */
export function SmartDownload({
  assets,
  names,
  version,
  fallbackLabel,
  downloadForLabel,
  otherLabel,
  location,
}: {
  assets: Partial<Record<PlatformKey, PrimaryAsset>>;
  names: Record<PlatformKey, string>;
  version: string | null;
  fallbackLabel: string;
  downloadForLabel: string;
  otherLabel: string;
  location: "hero" | "cta";
}) {
  const [platform, setPlatform] = useState<PlatformKey | null>(null);

  useEffect(() => {
    void detectPlatform().then((key) => {
      if (key && assets[key]) setPlatform(key);
    });
  }, [assets]);

  const asset = platform ? assets[platform] : undefined;

  if (!platform || !asset) {
    return (
      <a className="button button-primary" href="#downloads" data-umami-event="download_section_click" data-umami-event-location={location}>
        {fallbackLabel} <IconDownload />
      </a>
    );
  }

  return (
    <>
      <a
        className="button button-primary"
        href={asset.url}
        data-umami-event="download"
        data-umami-event-platform={platform}
        data-umami-event-format={asset.format}
        data-umami-event-location={location}
      >
        <IconDownload /> {downloadForLabel.replace("{os}", names[platform])}
      </a>
      <span className="smart-download-meta">
        {[version, asset.format.slice(1).toUpperCase(), asset.size].filter(Boolean).join(" · ")}
        {" · "}
        <a href="#downloads">{otherLabel}</a>
      </span>
    </>
  );
}
