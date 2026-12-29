import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AudioLines,
  FileAudio,
  FolderOpen,
  LoaderCircle,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { InlineAudioPreview } from "@/components/AudioPlayer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionLabel } from "@/components/ui/section-label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorMessage } from "@/components/ui/status-banner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { fileName } from "@/lib/app-helpers";
import type { ImportStatus } from "@/lib/app-types";
import type { UiCopy } from "@/lib/i18n";
import type { ProgressEvent, SeedVieNeuResult, VoiceKind, VoiceProfile } from "@/lib/sidecar";

function VoiceProfilesView({
  voices,
  presetVoices,
  isLoading,
  listError,
  formError,
  profileName,
  profileKind,
  profilePresetId,
  refAudio,
  refText,
  designInstruction,
  isSaving,
  isImporting,
  isImportingSeed,
  isSeedingVieNeu,
  isCancellingSeed,
  seedProgress,
  seedResult,
  seedError,
  importStatus,
  seedImportStatus,
  deletingVoice,
  copy,
  onChooseReference,
  onImportVoiceFile,
  onImportSeedFolder,
  onSeedVieNeuVoices,
  onCancelSeed,
  onProfileNameChange,
  onProfilePresetIdChange,
  onRefTextChange,
  onProfileKindChange,
  onDesignInstructionChange,
  onSave,
  onRetry,
  onUse,
  onDelete,
}: {
  voices: VoiceProfile[];
  presetVoices: Array<{ id: string; name: string; label: string }>;
  isLoading: boolean;
  listError: string | null;
  formError: string | null;
  profileName: string;
  profileKind: VoiceKind;
  profilePresetId: string;
  refAudio: string | null;
  refText: string;
  designInstruction: string;
  isSaving: boolean;
  isImporting: boolean;
  isImportingSeed: boolean;
  isSeedingVieNeu: boolean;
  isCancellingSeed: boolean;
  seedProgress: ProgressEvent | null;
  seedResult: SeedVieNeuResult | null;
  seedError: string | null;
  importStatus: ImportStatus | null;
  seedImportStatus: ImportStatus | null;
  deletingVoice: string | null;
  copy: UiCopy;
  onChooseReference: () => void;
  onImportVoiceFile: () => void;
  onImportSeedFolder: () => void;
  onSeedVieNeuVoices: () => void;
  onCancelSeed: () => void;
  onProfileNameChange: (value: string) => void;
  onProfilePresetIdChange: (value: string) => void;
  onRefTextChange: (value: string) => void;
  onProfileKindChange: (value: VoiceKind) => void;
  onDesignInstructionChange: (value: string) => void;
  onSave: () => Promise<void>;
  onRetry: () => void;
  onUse: (name: string) => void;
  onDelete: (name: string) => void;
}) {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const activeImportStatus = importStatus ?? seedImportStatus;
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | VoiceKind>("all");
  const [languageFilter, setLanguageFilter] = useState<"all" | "en" | "vi">("all");
  const term = query.trim().toLowerCase();
  const filteredVoices = voices.filter((voice) => {
    const matchesKind = kindFilter === "all" || voice.kind === kindFilter;
    const matchesLanguage = languageFilter === "all" || voice.language === languageFilter;
    return matchesKind && matchesLanguage && (!term || voice.name.toLowerCase().includes(term));
  });
  return (
    <div>
      <PageHeader
        eyebrow={copy.profilesEyebrow}
        title={copy.profilesTitle}
        description={copy.profilesDescription}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={onSeedVieNeuVoices}
              disabled={isSeedingVieNeu}
            >
              {isSeedingVieNeu ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <AudioLines className="size-4 text-(--accent)" />
              )}
              {isSeedingVieNeu ? copy.seedingVieNeuVoices : copy.seedVieNeuVoices}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={onImportVoiceFile}
              disabled={isImporting || isImportingSeed || isSaving}
            >
              {isImporting ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <FileAudio className="size-4 text-(--accent)" />
              )}
              {isImporting ? copy.importingVoiceFile : copy.importVoiceFile}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={onImportSeedFolder}
              disabled={isImporting || isImportingSeed || isSaving}
            >
              {isImportingSeed ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <FolderOpen className="size-4 text-(--accent)" />
              )}
              {isImportingSeed ? copy.importingSeedFolder : copy.importSeedFolder}
            </Button>
          </div>
        }
      />
      <ul className="mb-5 space-y-1 text-xs leading-5 text-(--muted-foreground)">
        <li>
          <span className="font-semibold text-(--foreground)">{copy.importVoiceFile}:</span>{" "}
          {copy.voiceImportDescription}
        </li>
        <li>
          <span className="font-semibold text-(--foreground)">{copy.importSeedFolder}:</span>{" "}
          {copy.seedImportDescription}
        </li>
      </ul>
      {activeImportStatus && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm ${activeImportStatus.tone === "error" ? "border-(--destructive-border) bg-(--destructive-surface) text-(--destructive)" : "border-(--success-border) bg-(--success-surface) text-(--success)"}`}
          role={activeImportStatus.tone === "error" ? "alert" : "status"}
        >
          {activeImportStatus.message}
        </div>
      )}
      {(isSeedingVieNeu || seedResult || seedError) && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm ${seedError || seedResult?.failed.length || seedResult?.unfinished.length ? "border-(--destructive-border) bg-(--destructive-surface) text-(--destructive)" : "border-(--accent-border) bg-(--accent-soft) text-(--foreground)"}`}
          role={
            seedError || seedResult?.failed.length || seedResult?.unfinished.length
              ? "alert"
              : "status"
          }
        >
          {seedError ? (
            <p>{seedError}</p>
          ) : (
            <div className="space-y-2">
              {isSeedingVieNeu && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex min-w-0 items-center gap-2">
                    <LoaderCircle className="size-4 shrink-0 animate-spin" />
                    <span className="truncate">
                      {seedProgress?.message ?? copy.seedingVieNeuVoices}
                      {seedProgress?.preset_id ? ` · ${seedProgress.preset_id}` : ""}
                      {seedProgress?.current && seedProgress.total
                        ? ` · ${seedProgress.current}/${seedProgress.total}`
                        : ""}
                    </span>
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onCancelSeed}
                    disabled={isCancellingSeed}
                  >
                    {isCancellingSeed ? copy.cancellingSeed : copy.cancelSeed}
                  </Button>
                </div>
              )}
              {seedResult && (
                <>
                  <p>
                    {seedResult.cancelled ? copy.seedVieNeuCancelled : copy.seedVieNeuCompleted}
                    {" · "}
                    {seedResult.profiles.filter((item) => item.status === "created").length}{" "}
                    {copy.seedCreated}
                    {" · "}
                    {seedResult.profiles.filter((item) => item.status === "updated").length}{" "}
                    {copy.seedUpdated}
                    {" · "}
                    {seedResult.profiles.filter((item) => item.status === "reused").length}{" "}
                    {copy.seedReused}
                  </p>
                  {seedResult.failed.length > 0 && (
                    <p>
                      {copy.seedFailed}:{" "}
                      {seedResult.failed
                        .map((item) => `${item.preset_id} (${item.message})`)
                        .join(", ")}
                    </p>
                  )}
                  {seedResult.unfinished.length > 0 && (
                    <p>
                      {copy.seedUnfinished}: {seedResult.unfinished.join(", ")}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
      <div className="grid items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1fr)_320px] min-[1320px]:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <div>
              <SectionLabel>{copy.voiceLibrary}</SectionLabel>
              <CardTitle className="mt-2 first-letter:uppercase">
                {copy.savedProfiles} · {voices.length}
              </CardTitle>
            </div>
            {isLoading && <LoaderCircle className="size-4 animate-spin text-(--accent)" />}
          </CardHeader>
          <CardContent>
            <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="relative w-full">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--muted-foreground)"
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={copy.searchVoice}
                  aria-label={copy.searchVoice}
                  className="h-9 pl-8"
                />
              </div>
              <ToggleGroup
                multiple={false}
                value={[kindFilter]}
                onValueChange={(value) => {
                  if (value[0]) setKindFilter(value[0] as "all" | VoiceKind);
                }}
                spacing={1}
                aria-label={copy.all}
              >
                {(
                  [
                    ["all", copy.allTypes],
                    ["clone", copy.cloneVoice],
                    ["design", copy.designVoice],
                    ["vieneu_preset", copy.vieneuPresetProfile],
                  ] as const
                ).map(([value, label]) => (
                  <ToggleGroupItem key={value} value={value} variant="outline" size="sm">
                    {label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <ToggleGroup
                multiple={false}
                value={[languageFilter]}
                onValueChange={(value) => {
                  if (value[0]) setLanguageFilter(value[0] as "all" | "en" | "vi");
                }}
                spacing={1}
                aria-label={copy.synthesisLanguage}
              >
                {(
                  [
                    ["all", copy.allLanguages],
                    ["en", copy.english],
                    ["vi", copy.vietnamese],
                  ] as const
                ).map(([value, label]) => (
                  <ToggleGroupItem key={value} value={value} variant="outline" size="sm">
                    {label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            {listError && (
              <div className="mb-4 flex items-center justify-between gap-3">
                <ErrorMessage>{listError}</ErrorMessage>
                <Button variant="ghost" size="sm" onClick={onRetry} disabled={isLoading}>
                  {copy.retryProfiles}
                </Button>
              </div>
            )}
            {isLoading && !listError && (
              <div className="space-y-3">
                {[1, 2].map((item) => (
                  <Skeleton key={item} className="h-24 w-full" />
                ))}
              </div>
            )}
            {!isLoading && !listError && voices.length === 0 && (
              <div className="flex min-h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-(--border-strong) bg-(--surface-muted) p-8 text-center">
                <div className="grid size-12 place-items-center rounded-2xl bg-(--accent-soft) text-(--accent)">
                  <AudioLines className="size-5" />
                </div>
                <h3 className="mt-4 font-semibold">{copy.emptyProfilesTitle}</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-(--muted-foreground)">
                  {copy.emptyProfilesDescription}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-5"
                  onClick={() => nameInputRef.current?.focus()}
                >
                  <Plus className="size-4" />
                  {copy.createFirstProfile}
                </Button>
              </div>
            )}
            {!isLoading && !listError && voices.length > 0 && filteredVoices.length === 0 && (
              <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-(--border-strong) bg-(--surface-muted) p-8 text-center">
                <div className="grid size-10 place-items-center rounded-xl bg-(--accent-soft) text-(--accent)">
                  <Search className="size-4" />
                </div>
                <p className="mt-3 text-sm font-semibold">{copy.noVoiceMatches}</p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setQuery("");
                    setKindFilter("all");
                    setLanguageFilter("all");
                  }}
                >
                  {copy.clearFilters}
                </Button>
              </div>
            )}
            {!isLoading && !listError && voices.length > 0 && filteredVoices.length > 0 && (
              <div className="space-y-3">
                <AnimatePresence initial={false}>
                  {filteredVoices.map((voice) => {
                    const manifestPreset =
                      voice.kind === "vieneu_preset"
                        ? presetVoices.find((item) => item.id === voice.preset_id)
                        : undefined;
                    return (
                      <motion.article
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        key={voice.name}
                        className="rounded-2xl border border-(--border) bg-(--surface-muted) p-4 transition-colors hover:border-(--border-strong)"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-(--accent) text-white">
                              <AudioLines className="size-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="truncate font-semibold">{voice.name}</h3>
                                <Badge variant="success">{copy.profileReady}</Badge>
                                <Badge variant="outline">
                                  {voice.kind === "design"
                                    ? copy.designVoice
                                    : voice.kind === "vieneu_preset"
                                      ? copy.vieneuPresetProfile
                                      : copy.cloneVoice}
                                </Badge>
                                {voice.is_default && <Badge>{copy.defaultVoice}</Badge>}
                              </div>
                              <p className="mt-1 flex items-center gap-1.5 truncate font-mono text-[10px] uppercase tracking-[0.08em] text-(--muted-foreground)">
                                {voice.kind === "design" ? (
                                  <Sparkles className="size-3" />
                                ) : (
                                  <FileAudio className="size-3" />
                                )}
                                {voice.kind === "vieneu_preset"
                                  ? `${copy.presetIdLabel}: ${voice.preset_id ?? ""}${manifestPreset ? ` · ${manifestPreset.name} · ${manifestPreset.label}` : ""}`
                                  : `${voice.language?.toUpperCase()} · ${
                                      voice.kind === "design"
                                        ? copy.designProfileSummary
                                        : fileName(voice.ref_audio ?? undefined)
                                    }`}
                              </p>
                            </div>
                          </div>
                          <Button
                            variant="destructive"
                            size="icon"
                            aria-label={`${copy.deleteProfile}: ${voice.name}`}
                            onClick={() => onDelete(voice.name)}
                            disabled={deletingVoice === voice.name}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-(--border) pt-3">
                          <div className="min-w-0 text-xs text-(--muted-foreground)">
                            {voice.kind === "design" ? (
                              <span className="line-clamp-2">
                                {voice.design_instruction ?? copy.designProfileSummary}
                              </span>
                            ) : voice.kind === "vieneu_preset" ? (
                              <span>
                                {copy.providerVieNeu}
                                {voice.ref_audio ? " · OmniVoice WAV" : ""}
                                {manifestPreset
                                  ? ` · ${manifestPreset.name} · ${manifestPreset.label}`
                                  : ""}
                              </span>
                            ) : (
                              <span className="flex gap-3">
                                <span>{copy.sourceAudio}</span>
                                <span>·</span>
                                <span>
                                  {voice.ref_text?.trim()
                                    ? copy.transcriptIncluded
                                    : copy.noTranscript}
                                </span>
                              </span>
                            )}
                          </div>
                          <div className="ml-auto flex items-center gap-2">
                            {voice.ref_audio && (
                              <InlineAudioPreview
                                audioPath={voice.ref_audio}
                                label={copy.previewAudio}
                                pauseLabel={copy.pauseAudio}
                              />
                            )}
                            <Button size="sm" onClick={() => onUse(voice.name)}>
                              <Play className="size-3.5" />
                              {copy.useProfile}
                            </Button>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <div>
              <SectionLabel>{copy.createProfile}</SectionLabel>
              <CardTitle className="mt-2">{copy.createProfile}</CardTitle>
            </div>
            <Plus className="size-5 text-(--accent)" />
          </CardHeader>
          <CardContent>
            <CardDescription>
              {profileKind === "design"
                ? copy.createDesignProfileDescription
                : profileKind === "vieneu_preset"
                  ? copy.createVieNeuPresetProfileDescription
                  : copy.createProfileDescription}
            </CardDescription>
            {formError && (
              <div className="mt-4">
                <ErrorMessage>{formError}</ErrorMessage>
              </div>
            )}
            <form
              className="mt-5 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void onSave();
              }}
            >
              <div className="rounded-xl border border-(--border) bg-(--surface-muted) p-1">
                <ToggleGroup
                  multiple={false}
                  value={[profileKind]}
                  onValueChange={(value) => {
                    if (value[0]) onProfileKindChange(value[0] as VoiceKind);
                  }}
                  spacing={0}
                  className="grid w-full grid-cols-3"
                  aria-label={copy.createProfile}
                >
                  {(["clone", "design", "vieneu_preset"] as VoiceKind[]).map((kind) => (
                    <ToggleGroupItem
                      key={kind}
                      value={kind}
                      className="h-auto min-h-9 min-w-0 px-1.5 py-1.5 text-center text-xs leading-tight whitespace-normal text-balance"
                    >
                      {kind === "design"
                        ? copy.designVoice
                        : kind === "vieneu_preset"
                          ? copy.vieneuPresetProfile
                          : copy.cloneVoice}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="profile-name">{copy.profileName}</FieldLabel>
                  <Input
                    ref={nameInputRef}
                    id="profile-name"
                    value={profileName}
                    placeholder={copy.profileNamePlaceholder}
                    disabled={isSaving}
                    onChange={(event) => onProfileNameChange(event.target.value)}
                  />
                </Field>
                {profileKind === "clone" ? (
                  <>
                    <Field>
                      <FieldLabel>{copy.referenceAudio}</FieldLabel>
                      <div className="flex flex-col gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          className="w-full justify-start"
                          onClick={onChooseReference}
                          disabled={isSaving}
                        >
                          <FolderOpen className="size-4 text-(--accent)" />
                          <span className="truncate">
                            {refAudio ? fileName(refAudio) : copy.noAudioSelected}
                          </span>
                        </Button>
                        {refAudio && (
                          <div className="flex items-center gap-2">
                            <InlineAudioPreview
                              audioPath={refAudio}
                              label={copy.previewAudio}
                              pauseLabel={copy.pauseAudio}
                            />
                          </div>
                        )}
                      </div>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="profile-transcript">
                        {copy.referenceTranscript}
                      </FieldLabel>
                      <Textarea
                        id="profile-transcript"
                        value={refText}
                        placeholder={copy.optionalTranscript}
                        disabled={isSaving}
                        onChange={(event) => onRefTextChange(event.target.value)}
                      />
                    </Field>
                  </>
                ) : profileKind === "design" ? (
                  <Field>
                    <FieldLabel htmlFor="profile-design-instruction">
                      {copy.voiceDesignInstruction}
                    </FieldLabel>
                    <Textarea
                      id="profile-design-instruction"
                      value={designInstruction}
                      placeholder={copy.voiceDesignPlaceholder}
                      disabled={isSaving}
                      onChange={(event) => onDesignInstructionChange(event.target.value)}
                    />
                    <p className="text-xs leading-5 text-(--muted-foreground)">
                      {copy.voiceDesignExample}
                    </p>
                  </Field>
                ) : (
                  <Field>
                    <FieldLabel htmlFor="profile-vieneu-preset">
                      {copy.vieneuPresetSelector}
                    </FieldLabel>
                    {presetVoices.length > 0 ? (
                      <Select
                        value={profilePresetId || null}
                        items={presetVoices.map((voice) => ({
                          value: voice.id,
                          label: `${voice.name} · ${voice.label}`,
                        }))}
                        onValueChange={(value) => {
                          if (typeof value === "string") onProfilePresetIdChange(value);
                        }}
                        disabled={isSaving}
                      >
                        <SelectTrigger
                          id="profile-vieneu-preset"
                          aria-label={copy.vieneuPresetSelector}
                        >
                          <SelectValue placeholder={copy.vieneuPresetSelector} />
                        </SelectTrigger>
                        <SelectContent>
                          {presetVoices.map((voice) => (
                            <SelectItem key={voice.id} value={voice.id}>
                              {voice.name} · {voice.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="rounded-xl border border-(--border) bg-(--surface-muted) p-3 text-xs leading-5 text-(--muted-foreground)">
                        {copy.vieneuPresetCatalogUnavailable}
                      </p>
                    )}
                  </Field>
                )}
              </FieldGroup>
              <Button
                type="submit"
                className="w-full"
                disabled={
                  isSaving || (profileKind === "vieneu_preset" && presetVoices.length === 0)
                }
              >
                <Plus className="size-4" />
                {isSaving ? copy.savingProfile : copy.createProfileButton}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export { VoiceProfilesView };
