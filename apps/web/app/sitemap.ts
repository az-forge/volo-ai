import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

const PATHS = ["", "/features", "/changelog"] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.flatMap((path) =>
    (["vi", "en"] as const).map((locale) => ({
      url: `${SITE_URL}/${locale}${path}`,
      alternates: {
        languages: {
          en: `${SITE_URL}/en${path}`,
          vi: `${SITE_URL}/vi${path}`,
        },
      },
    })),
  );
}
