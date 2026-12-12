// Audio History rename targets become filenames, so new names accept only
// unaccented ASCII letters, digits, spaces, hyphens, and underscores.
export const AUDIO_HISTORY_STEM_PATTERN = /^[A-Za-z0-9 _-]+$/;

export function getAudioHistoryPageItems(
  page: number,
  pageCount: number,
): Array<number | "ellipsis"> {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "ellipsis", pageCount];
  if (page >= pageCount - 3) {
    return [1, "ellipsis", pageCount - 4, pageCount - 3, pageCount - 2, pageCount - 1, pageCount];
  }
  return [1, "ellipsis", page - 1, page, page + 1, "ellipsis", pageCount];
}
