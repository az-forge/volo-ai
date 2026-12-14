import type { Metadata } from "next";
import type { Locale } from "@/lib/site-copy";

export const SITE_URL = "https://voloai.n2q.site";
export const KOFI_URL = "https://ko-fi.com/n2q1910";

const ogLocale: Record<Locale, string> = { en: "en_US", vi: "vi_VN" };

/** Canonical URL, language alternates, and social cards for one localized page. */
export function pageMetadata(
  locale: Locale,
  path: "" | "/features" | "/changelog",
  title: string,
  description: string,
): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: `/${locale}${path}`,
      languages: {
        en: `/en${path}`,
        vi: `/vi${path}`,
        "x-default": `/vi${path}`,
      },
    },
    openGraph: {
      type: "website",
      siteName: "Volo AI",
      url: `/${locale}${path}`,
      title,
      description,
      locale: ogLocale[locale],
      alternateLocale: ogLocale[locale === "vi" ? "en" : "vi"],
    },
    twitter: { card: "summary", title, description },
  };
}
