import { useState } from "react";
import {
  Check,
  Copy,
  History,
  LoaderCircle,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { ErrorMessage } from "@/components/ui/status-banner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Waveform } from "@/components/ui/waveform";
import { InlineAudioPreview } from "@/components/AudioPlayer";
import { AUDIO_HISTORY_STEM_PATTERN, getAudioHistoryPageItems } from "@/lib/audio-history";
import type { AppLanguage, UiCopy } from "@/lib/i18n";
import type { AudioHistoryItem } from "@/lib/sidecar";
import { cn } from "@/lib/utils";

function AudioHistoryView({
  copy,
  appLanguage,
  items,
  total,
  page,
  pageCount,
  isLoading,
  error,
  deletingFileName,
  renamingFileName,
  onRetry,
  onPageChange,
  onDelete,
  onRename,
}: {
  copy: UiCopy;
  appLanguage: AppLanguage;
  items: AudioHistoryItem[];
  total: number;
  page: number;
  pageCount: number;
  isLoading: boolean;
  error: string | null;
  deletingFileName: string | null;
  renamingFileName: string | null;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onDelete: (fileName: string) => void;
  onRename: (fileName: string, newName: string) => Promise<void>;
}) {
  const [confirmDeleteFileName, setConfirmDeleteFileName] = useState<string | null>(null);
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [copiedFileName, setCopiedFileName] = useState<string | null>(null);
  const [copyPathFailed, setCopyPathFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<"all" | "wav" | "mp3">("all");
  const [providerFilter, setProviderFilter] = useState<"all" | "omnivoice" | "vieneu">("all");
  const term = query.trim().toLowerCase();
  const filteredItems = items.filter((item) => {
    const matchesFormat = formatFilter === "all" || item.format === formatFilter;
    const matchesProvider = providerFilter === "all" || item.provider === providerFilter;
    const matchesText =
      !term ||
      item.id.toLowerCase().includes(term) ||
      (item.text ?? "").toLowerCase().includes(term) ||
      (item.voice_name ?? "").toLowerCase().includes(term);
    return matchesFormat && matchesProvider && matchesText;
  });
  const confirmedItem = items.find((item) => item.id === confirmDeleteFileName);
  const isRenaming = renameTargetId !== null && renamingFileName === renameTargetId;
  const locale = appLanguage === "vi" ? "vi-VN" : "en-US";
  const previousPageDisabled = page <= 1 || isLoading;
  const nextPageDisabled = page >= pageCount || isLoading;

  function openRenameDialog(item: AudioHistoryItem) {
    setRenameTargetId(item.id);
    setRenameDraft(item.id.replace(/\.[^.]+$/, ""));
    setRenameError(null);
  }

  function closeRenameDialog() {
    setRenameTargetId(null);
    setRenameError(null);
  }

  async function submitRename() {
    if (!renameTargetId) return;
    const stem = renameDraft.trim();
    const currentStem = renameTargetId.replace(/\.[^.]+$/, "");
    if (stem === currentStem) {
      closeRenameDialog();
      return;
    }
    if (!stem || !AUDIO_HISTORY_STEM_PATTERN.test(stem)) {
      setRenameError(copy.audioHistoryRenameInvalid);
      return;
    }
    try {
      await onRename(renameTargetId, stem);
      closeRenameDialog();
    } catch (reason) {
      setRenameError(reason instanceof Error ? reason.message : copy.audioHistoryRenameFailed);
    }
  }

  async function copyAudioPath(item: AudioHistoryItem) {
    try {
      await navigator.clipboard.writeText(item.audio_path);
      setCopyPathFailed(false);
      setCopiedFileName(item.id);
      window.setTimeout(() => {
        setCopiedFileName((current) => (current === item.id ? null : current));
      }, 2000);
    } catch {
      setCopyPathFailed(true);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={copy.audioHistoryEyebrow}
        title={copy.audioHistoryTitle}
        description={copy.audioHistoryDescription}
        action={
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-(--muted-foreground) sm:inline">
              {total} {copy.audioHistoryCount}
            </span>
            <Button variant="secondary" onClick={onRetry} disabled={isLoading}>
              {isLoading ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <RotateCcw className="size-4" />
              )}
              <span>{copy.audioHistoryRetry}</span>
            </Button>
          </div>
        }
      />
      <p className="mb-4 text-xs text-(--muted-foreground) sm:hidden">
        {total} {copy.audioHistoryCount}
      </p>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--muted-foreground)"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={copy.audioHistorySearch}
            aria-label={copy.audioHistorySearch}
            className="h-9 pl-8"
          />
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-(--muted-foreground)">
          {copy.historyFormatFilter}
        </span>
        <ToggleGroup
          multiple={false}
          value={[formatFilter]}
          onValueChange={(value) => {
            if (value[0]) setFormatFilter(value[0] as "all" | "wav" | "mp3");
          }}
          spacing={1}
          aria-label={copy.outputFormat}
        >
          {(
            [
              ["all", copy.all],
              ["wav", "WAV"],
              ["mp3", "MP3"],
            ] as const
          ).map(([value, label]) => (
            <ToggleGroupItem key={value} value={value} variant="outline" size="sm">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-(--muted-foreground)">
          {copy.historySourceFilter}
        </span>
        <ToggleGroup
          multiple={false}
          value={[providerFilter]}
          onValueChange={(value) => {
            if (value[0]) setProviderFilter(value[0] as "all" | "omnivoice" | "vieneu");
          }}
          spacing={1}
          aria-label={copy.chooseProvider}
        >
          {(
            [
              ["all", copy.all],
              ["omnivoice", copy.providerOmni],
              ["vieneu", copy.providerVieNeu],
            ] as const
          ).map(([value, label]) => (
            <ToggleGroupItem key={value} value={value} variant="outline" size="sm">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {error && (
        <div className="mb-5">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}

      {copyPathFailed && (
        <div className="mb-5">
          <ErrorMessage>{copy.copyAudioPathFailed}</ErrorMessage>
        </div>
      )}

      {isLoading && items.length === 0 ? (
        <Card>
          <CardContent className="flex items-center gap-3 p-6 text-sm text-(--muted-foreground)">
            <LoaderCircle className="size-4 animate-spin" />
            {copy.audioHistoryLoading}
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        error ? null : (
          <Card>
            <CardContent className="flex flex-col items-center px-6 py-14 text-center">
              <div className="grid size-12 place-items-center rounded-2xl bg-(--accent-soft) text-(--accent)">
                <History className="size-5" />
              </div>
              <h2 className="mt-4 font-semibold">{copy.audioHistoryEmptyTitle}</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-(--muted-foreground)">
                {copy.audioHistoryEmptyDescription}
              </p>
            </CardContent>
          </Card>
        )
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-(--muted-foreground)">
              {filteredItems.length} / {items.length} · {copy.audioHistoryPageScope}
            </p>
          </div>
          <div className="divide-y divide-(--border) overflow-hidden rounded-2xl border border-(--border) bg-(--surface) shadow-(--shadow-panel)">
            {filteredItems.map((item) => {
              const voiceName =
                item.voice_name === "auto"
                  ? copy.autoVoice
                  : item.voice_name === "design"
                    ? copy.designVoice
                    : item.voice_name === "file"
                      ? copy.referenceFile
                      : item.voice_name;
              const createdAt = new Date(item.created_at);
              const dateLabel = Number.isNaN(createdAt.valueOf())
                ? item.created_at
                : new Intl.DateTimeFormat(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(createdAt);
              // Untouched takes are named by UUID; their script says more than the file name.
              const scriptTitle =
                /^[0-9a-f]{32}\.[a-z0-9]+$/.test(item.id) && item.metadata_available && item.text
                  ? item.text
                  : null;

              return (
                <div
                  key={item.id}
                  className="group/row flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-(--surface-muted) sm:flex-row sm:items-center"
                >
                  <Waveform
                    seed={item.id}
                    label={item.id}
                    bars={28}
                    className="hidden h-8 w-24 shrink-0 sm:flex"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="line-clamp-2 min-w-0 text-sm font-semibold leading-6">
                        {scriptTitle ?? item.id}
                      </h2>
                      <Badge variant="outline">{item.format}</Badge>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-(--muted-foreground)">
                      <span>{dateLabel}</span>
                      {item.provider && (
                        <span>{item.provider === "vieneu" ? "VieNeu" : "OmniVoice"}</span>
                      )}
                      {voiceName && <span>{voiceName}</span>}
                      {scriptTitle && <span className="font-mono">{item.id}</span>}
                    </div>
                    {!scriptTitle && item.metadata_available && item.text && (
                      <p className="mt-1 line-clamp-1 text-xs leading-5 text-(--muted-foreground)">
                        {item.text}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 transition-opacity sm:opacity-0 sm:group-hover/row:opacity-100 sm:group-focus-within/row:opacity-100">
                    <InlineAudioPreview
                      audioPath={item.audio_path}
                      label={copy.previewAudio}
                      pauseLabel={copy.pauseAudio}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5 px-2.5 text-xs"
                      aria-label={`${copy.audioHistoryRename}: ${item.id}`}
                      title={copy.audioHistoryRename}
                      disabled={Boolean(deletingFileName) || Boolean(renamingFileName)}
                      onClick={() => openRenameDialog(item)}
                    >
                      <Pencil className="size-3.5" />
                      <span>{copy.audioHistoryRename}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5 px-2.5 text-xs text-(--muted-foreground) hover:text-(--foreground)"
                      aria-label={`${copy.copyAudioPath}: ${item.id}`}
                      title={copiedFileName === item.id ? copy.copied : copy.copyAudioPath}
                      onClick={() => void copyAudioPath(item)}
                    >
                      {copiedFileName === item.id ? (
                        <>
                          <Check className="size-3.5 text-(--success)" />
                          <span className="text-(--success)">{copy.copied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          <span>{copy.copyAudioPath}</span>
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`${copy.audioHistoryDelete}: ${item.id}`}
                      title={copy.audioHistoryDelete}
                      disabled={Boolean(deletingFileName) || Boolean(renamingFileName)}
                      onClick={() => setConfirmDeleteFileName(item.id)}
                    >
                      <Trash2 className="size-4 text-(--destructive)" />
                    </Button>
                  </div>
                </div>
              );
            })}
            {filteredItems.length === 0 && (
              <div className="px-4 py-12 text-center text-sm text-(--muted-foreground)">
                {copy.audioHistoryFilterEmpty}
              </div>
            )}
          </div>
        </>
      )}

      {pageCount > 1 && (
        <Pagination className="mt-6" aria-label={copy.audioHistoryPagination}>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                href="#"
                text={copy.audioHistoryPreviousPage}
                aria-label={copy.audioHistoryPreviousPage}
                aria-disabled={previousPageDisabled}
                tabIndex={previousPageDisabled ? -1 : undefined}
                className={cn(previousPageDisabled && "pointer-events-none opacity-50")}
                onClick={(event) => {
                  event.preventDefault();
                  if (page > 1 && !isLoading) onPageChange(page - 1);
                }}
              />
            </PaginationItem>
            {getAudioHistoryPageItems(page, pageCount).map((pageItem, index) => (
              <PaginationItem key={`${pageItem}-${index}`}>
                {pageItem === "ellipsis" ? (
                  <PaginationEllipsis />
                ) : (
                  <PaginationLink
                    href="#"
                    isActive={pageItem === page}
                    aria-label={`${copy.audioHistoryPage} ${pageItem}`}
                    aria-disabled={isLoading}
                    tabIndex={isLoading ? -1 : undefined}
                    className={cn(isLoading && "pointer-events-none opacity-50")}
                    onClick={(event) => {
                      event.preventDefault();
                      if (!isLoading && pageItem !== page) onPageChange(pageItem);
                    }}
                  >
                    {pageItem}
                  </PaginationLink>
                )}
              </PaginationItem>
            ))}
            <PaginationItem>
              <PaginationNext
                href="#"
                text={copy.audioHistoryNextPage}
                aria-label={copy.audioHistoryNextPage}
                aria-disabled={nextPageDisabled}
                tabIndex={nextPageDisabled ? -1 : undefined}
                className={cn(nextPageDisabled && "pointer-events-none opacity-50")}
                onClick={(event) => {
                  event.preventDefault();
                  if (page < pageCount && !isLoading) onPageChange(page + 1);
                }}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteFileName)}
        title={copy.audioHistoryDelete}
        description={copy.audioHistoryConfirmDelete}
        confirmLabel={copy.audioHistoryDelete}
        cancelLabel={copy.cancel}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteFileName(null);
        }}
        onConfirm={() => {
          if (confirmedItem) onDelete(confirmedItem.id);
          setConfirmDeleteFileName(null);
        }}
        busy={deletingFileName === confirmDeleteFileName}
      />

      <AlertDialog
        open={Boolean(renameTargetId)}
        onOpenChange={(open) => {
          if (!open) closeRenameDialog();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{copy.audioHistoryRenameTitle}</AlertDialogTitle>
            <AlertDialogDescription>{copy.audioHistoryRenameDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="audio-history-rename">{copy.audioHistoryRenameLabel}</FieldLabel>
            <Input
              id="audio-history-rename"
              value={renameDraft}
              disabled={isRenaming}
              autoFocus
              onChange={(event) => {
                setRenameDraft(event.target.value);
                setRenameError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void submitRename();
                }
              }}
            />
            {renameTargetId && (
              <p className="text-xs text-(--muted-foreground)">
                {renameTargetId.slice(renameTargetId.lastIndexOf("."))}
              </p>
            )}
            {renameError && <FieldError>{renameError}</FieldError>}
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRenaming}>{copy.cancel}</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              disabled={isRenaming}
              onClick={() => void submitRename()}
            >
              {isRenaming && <LoaderCircle className="size-4 animate-spin" />}
              {copy.audioHistoryRename}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export { AudioHistoryView };
