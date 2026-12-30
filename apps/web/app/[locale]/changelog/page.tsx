import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { IconArrowRight, IconClock } from "@/components/icons";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { getChangelogEntries, renderChangelogMarkdown } from "@/lib/changelog";
import { copy, isLocale } from "@/lib/site-copy";
import { pageMetadata } from "@/lib/seo";

export const runtime = "nodejs";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const localeCopy = copy[locale];
  return pageMetadata(locale, "/changelog", localeCopy.changelogMetadataTitle, localeCopy.changelogMetadataDescription);
}

export default async function ChangelogPage({ params }: PageProps) {
  const { locale: requestedLocale } = await params;
  if (!isLocale(requestedLocale)) notFound();

  const locale = requestedLocale;
  const text = copy[locale];
  const entries = await getChangelogEntries();

  return (
    <>
      <a className="skip-link" href="#main-content">
        {locale === "vi" ? "Chuyển đến nội dung chính" : "Skip to main content"}
      </a>

      <SiteHeader locale={locale} text={text} kind="changelog" />

      <main id="main-content">
        <section className="changelog-section page-shell" aria-labelledby="changelog-title">
          <div className="changelog-head">
            <p className="eyebrow"><span className="eyebrow-mark" aria-hidden="true" />{text.changelogEyebrow}</p>
            <h1 id="changelog-title">
              {text.changelogTitle}<br />
              <em>{text.changelogAccent}</em>
            </h1>
            <p className="changelog-intro">{text.changelogIntro}</p>
            <p className="changelog-install">
              <a className="button button-secondary" href={`/${locale}#downloads`} data-umami-event="download_section_click" data-umami-event-location="changelog">
                {text.heroAction} <IconArrowRight />
              </a>
            </p>
          </div>

          {entries.length > 0 ? (
            <ol className="changelog-list">
              {entries.map((entry) => (
                <li key={entry.tag} id={entry.tag}>
                  <article className="changelog-entry">
                    <div className="changelog-entry-head">
                      <div className="changelog-entry-meta">
                        <h2>{entry.tag}</h2>
                      </div>
                    </div>
                    {entry.body !== "" && (
                      <div
                        className="changelog-notes"
                        dangerouslySetInnerHTML={{ __html: renderChangelogMarkdown(entry.body) }}
                      />
                    )}
                  </article>
                </li>
              ))}
            </ol>
          ) : (
            <div className="release-banner changelog-state release-no-release" aria-live="polite">
              <div className="release-mark" aria-hidden="true"><IconClock /></div>
              <div className="release-copy">
                <p className="release-label">{text.changelogEyebrow}</p>
                <h2>{text.changelogEmptyTitle}</h2>
                <p>{text.changelogEmptyBody}</p>
              </div>
            </div>
          )}
        </section>
      </main>

      <SiteFooter locale={locale} text={text} />
    </>
  );
}
