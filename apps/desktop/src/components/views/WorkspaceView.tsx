import { useLayoutEffect, useRef, useState } from "react";
import {
  Check,
  CircleStop,
  Clock,
  Copy,
  FolderOpen,
  History,
  LoaderCircle,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Badge } from "@/components/ui/badge";
import { Disclosure } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { SectionLabel } from "@/components/ui/section-label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ErrorMessage } from "@/components/ui/status-banner";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip } from "@/components/ui/tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AudioPlayer } from "@/components/AudioPlayer";
import { ElapsedTime } from "@/components/ui/elapsed-time";
import { fileName, formatDuration, providerIsReady } from "@/lib/app-helpers";
import type { UiCopy } from "@/lib/i18n";
import type {
  AudioFormat,
  Language,
  ProviderId,
  ProviderStatus,
  SynthesisResult,
  VoiceMode,
  VoiceProfile,
} from "@/lib/sidecar";
import {
  DEFAULT_ADVANCED,
  DEFAULT_VIENEU,
  MAX_SESSION_TAKES,
  SAMPLE_SCRIPTS,
  estimateSpeechSeconds,
  type AdvancedDraft,
  type TakeItem,
  type VieNeuDraft,
} from "@/lib/workspace-model";

function AdvancedNumberField({
  label,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  min: string;
  max?: string;
  step: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function WorkspaceView({
  copy,
  provider,
  providerStatuses,
  onProviderChange,
  mode,
  language,
  text,
  speed,
  format,
  advanced,
  advancedError,
  vieneuAdvanced,
  vieneuAdvancedError,
  voices,
  presetVoices,
  selectedVoice,
  refAudio,
  result,
  error,
  isGenerating,
  takes,
  activeTakeId,
  onSelectTake,
  onLanguageChange,
  onTextChange,
  onSpeedChange,
  onFormatChange,
  onAdvancedChange,
  onVieNeuAdvancedChange,
  onVoiceSelectionChange,
  onChooseReference,
  onSynthesize,
  onCancelSynthesis,
  onExport,
}: {
  copy: UiCopy;
  provider: ProviderId;
  providerStatuses: Record<ProviderId, ProviderStatus> | null;
  onProviderChange: (provider: ProviderId) => void;
  mode: VoiceMode;
  language: Language;
  text: string;
  speed: number;
  format: AudioFormat;
  advanced: AdvancedDraft;
  advancedError: string | null;
  vieneuAdvanced: VieNeuDraft;
  vieneuAdvancedError: string | null;
  voices: VoiceProfile[];
  presetVoices: Array<{ id: string; name: string; label: string }>;
  selectedVoice: string;
  refAudio: string | null;
  result: SynthesisResult | null;
  error: string | null;
  isGenerating: boolean;
  takes: TakeItem[];
  activeTakeId: string | null;
  onSelectTake: (take: TakeItem) => void;
  onLanguageChange: (language: Language) => void;
  onTextChange: (text: string) => void;
  onSpeedChange: (speed: number) => void;
  onFormatChange: (format: AudioFormat) => void;
  onAdvancedChange: (patch: Partial<AdvancedDraft>) => void;
  onVieNeuAdvancedChange: (patch: Partial<VieNeuDraft>) => void;
  onVoiceSelectionChange: (name: string) => void;
  onChooseReference: () => void;
  onSynthesize: () => void;
  onCancelSynthesis: () => void;
  onExport: () => void;
}) {
  const isOmniVoice = provider === "omnivoice";
  const hasUnreadyProvider = Boolean(
    providerStatuses &&
    (!providerIsReady(providerStatuses.omnivoice) || !providerIsReady(providerStatuses.vieneu)),
  );
  const visibleVoices = isOmniVoice
    ? voices.filter((voice) => voice.kind !== "vieneu_preset" || Boolean(voice.ref_audio))
    : // VieNeu preset profiles duplicate the preset entries listed above them.
      voices.filter((voice) => voice.kind === "clone");
  if (isOmniVoice) {
    visibleVoices.sort(
      (left, right) => Number(right.language === language) - Number(left.language === language),
    );
  }
  const selectedSource = isOmniVoice
    ? mode === "profile"
      ? `profile:${selectedVoice}`
      : "auto"
    : mode === "profile"
      ? `profile:${selectedVoice}`
      : mode === "file"
        ? "file"
        : `preset:${selectedVoice}`;
  const voiceItems = [
    ...(isOmniVoice
      ? [{ value: "auto", label: `${copy.autoVoice} · ${copy.autoVoiceDescription}` }]
      : presetVoices.map((voice) => ({ value: `preset:${voice.id}`, label: voice.label }))),
    ...(!isOmniVoice ? [{ value: "file", label: copy.referenceFile }] : []),
    ...visibleVoices.map((voice) => ({
      value: `profile:${voice.name}`,
      label:
        voice.kind === "vieneu_preset"
          ? (presetVoices.find((preset) => preset.id === voice.preset_id)?.label ?? voice.name)
          : `${voice.name} · ${voice.language?.toUpperCase() ?? ""}${voice.is_default ? ` · ${copy.defaultVoice}` : ""}`,
    })),
  ];
  const speedPresets = [0.8, 1.0, 1.25, 1.5];

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const estSeconds = estimateSpeechSeconds(text, provider, speed);
  const [copiedText, setCopiedText] = useState(false);

  const handleCopyText = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {}
  };

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Selection offsets saved on blur — the menu opens after the textarea has
  // lost focus, so the click handler cannot read them live. `draft` scopes the
  // range: a programmatic draft swap (sample script, take load, clear) makes
  // it stale, so inserts then append at the end of the new draft.
  const savedRange = useRef<{ start: number; end: number; draft: string } | null>(null);
  const cueChosen = useRef(false);
  const pendingCaret = useRef<number | null>(null);

  const emotionCues = [
    { emoji: "😂", label: copy.emotionLaugh, tag: "[cười]" },
    { emoji: "😮‍💨", label: copy.emotionSigh, tag: "[thở dài]" },
    { emoji: "🗣️", label: copy.emotionClearThroat, tag: "[hắng giọng]" },
  ] as const;

  // After the controlled value commits, put the caret just after the inserted
  // emoji. Focus comes from the menu's finalFocus; this only sets the offsets.
  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    const caret = pendingCaret.current;
    pendingCaret.current = null;
    textareaRef.current?.setSelectionRange(caret, caret);
  }, [text]);

  const insertEmotionCue = (emoji: string) => {
    // Use the blur-saved range only while the draft is unchanged since blur;
    // clamp it in case the value shrank while keeping the same content length.
    const saved = savedRange.current;
    const valid = saved && saved.draft === text;
    const start = valid ? Math.min(saved.start, text.length) : text.length;
    const end = valid ? Math.min(saved.end, text.length) : start;
    const caret = start + emoji.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    cueChosen.current = true;
    savedRange.current = { start: caret, end: caret, draft: next };
    if (next === text) {
      // Replacing an identical emoji commits nothing, so the layout effect
      // never runs — restore the caret directly; finalFocus still refocuses.
      textareaRef.current?.setSelectionRange(caret, caret);
    } else {
      pendingCaret.current = caret;
    }
    onTextChange(next);
  };

  const currentSamples = SAMPLE_SCRIPTS[language] || SAMPLE_SCRIPTS.en;

  // Describe the take being played, not the current form selection.
  const activeTake = takes.find((take) => take.id === activeTakeId);

  return (
    <div>
      <PageHeader
        eyebrow={copy.voiceWorkspace}
        title={copy.title}
        description={copy.workspaceDescription}
        action={
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">
              {isOmniVoice ? copy.providerOmni : copy.providerVieNeu}
            </Badge>
            <Badge variant="success">
              <span className="mr-2 size-1.5 rounded-full bg-(--success)" />
              {copy.modelReady}
            </Badge>
          </div>
        }
      />
      <div className="grid items-start gap-5 min-[1180px]:grid-cols-[minmax(0,1fr)_340px] min-[1320px]:grid-cols-[minmax(0,1fr)_356px]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-(--border) pb-4">
            <div className="flex flex-wrap items-center justify-between gap-4 w-full">
              <div>
                <SectionLabel>{copy.scriptCanvas}</SectionLabel>
                <CardTitle className="mt-1">{copy.untitledSpeech}</CardTitle>
              </div>

              {/* Stats & Actions */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Word & Duration Pill */}
                <div className="flex items-center gap-2 rounded-xl border border-(--border) bg-(--surface-muted) px-3 py-1.5 font-mono text-xs text-(--muted-foreground)">
                  <span className="font-semibold text-(--foreground)">
                    {wordCount} {copy.words}
                  </span>
                  <span>·</span>
                  <span>
                    {text.length} {copy.characters}
                  </span>
                  <span>·</span>
                  <span className="flex items-center gap-1 text-(--accent)">
                    <Clock className="size-3" />~
                    {estSeconds < 60 ? `${estSeconds}s` : formatDuration(estSeconds)}{" "}
                    {copy.estimatedDuration}
                  </span>
                </div>

                <MenuPrimitive.Root>
                  <MenuPrimitive.Trigger
                    render={
                      <Button
                        variant="secondary"
                        size="sm"
                        className="h-8 gap-1.5 text-xs"
                        title={copy.sampleScripts}
                      >
                        <Wand2 className="size-3.5 text-(--accent)" />
                        <span>{copy.sampleScripts}</span>
                      </Button>
                    }
                  />
                  <MenuPrimitive.Portal>
                    <MenuPrimitive.Positioner align="end" sideOffset={6} className="z-[90]">
                      <MenuPrimitive.Popup className="min-w-56 rounded-xl border border-(--border-strong) bg-(--surface) p-1.5 shadow-(--shadow-modal) outline-none">
                        {currentSamples.map((sample) => (
                          <MenuPrimitive.Item
                            key={sample.titleKey}
                            onClick={() => onTextChange(sample.text)}
                            className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-(--secondary-foreground) outline-none data-[highlighted]:bg-(--surface-strong) data-[highlighted]:text-(--foreground)"
                          >
                            <Sparkles className="size-3.5 text-(--accent)" />
                            <span>{copy[sample.titleKey as keyof UiCopy] as string}</span>
                          </MenuPrimitive.Item>
                        ))}
                      </MenuPrimitive.Popup>
                    </MenuPrimitive.Positioner>
                  </MenuPrimitive.Portal>
                </MenuPrimitive.Root>

                {!isOmniVoice && (
                  <MenuPrimitive.Root
                    onOpenChange={(open) => {
                      if (open) cueChosen.current = false;
                    }}
                  >
                    <MenuPrimitive.Trigger
                      render={
                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-8 gap-1.5 text-xs"
                          title={copy.emotionCues}
                          aria-label={copy.emotionCues}
                        >
                          <Smile className="size-3.5 text-(--accent)" />
                          <span>{copy.emotionCues}</span>
                        </Button>
                      }
                    />
                    <MenuPrimitive.Portal>
                      <MenuPrimitive.Positioner align="end" sideOffset={6} className="z-[90]">
                        <MenuPrimitive.Popup
                          finalFocus={() => (cueChosen.current ? textareaRef.current : true)}
                          className="min-w-56 rounded-xl border border-(--border-strong) bg-(--surface) p-1.5 shadow-(--shadow-modal) outline-none"
                        >
                          {emotionCues.map((cue) => (
                            <MenuPrimitive.Item
                              key={cue.tag}
                              onClick={() => insertEmotionCue(cue.emoji)}
                              className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-(--secondary-foreground) outline-none data-[highlighted]:bg-(--surface-strong) data-[highlighted]:text-(--foreground)"
                            >
                              <span aria-hidden className="w-5 text-center">
                                {cue.emoji}
                              </span>
                              <span>{cue.label}</span>
                              <span className="ml-auto font-mono text-[10px] text-(--muted-foreground)">
                                {cue.tag}
                              </span>
                            </MenuPrimitive.Item>
                          ))}
                          <div className="mt-1 border-t border-(--border) px-2.5 py-1.5 text-[10px] leading-4 text-(--muted-foreground)">
                            {copy.emotionCuesNote}
                          </div>
                        </MenuPrimitive.Popup>
                      </MenuPrimitive.Positioner>
                    </MenuPrimitive.Portal>
                  </MenuPrimitive.Root>
                )}

                <div className="flex items-center">
                  {/* Copy text */}
                  <Tooltip label={copy.copyScript}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCopyText}
                      className="h-8 px-2.5 text-xs text-(--muted-foreground) hover:text-(--foreground)"
                      aria-label={copy.copyScript}
                    >
                      {copiedText ? (
                        <Check className="size-3.5 text-(--success)" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </Button>
                  </Tooltip>

                  {/* Clear text */}
                  {text.length > 0 && (
                    <Tooltip label={copy.clearScript}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onTextChange("")}
                        className="h-8 px-2 text-xs text-(--muted-foreground) hover:text-(--destructive)"
                        aria-label={copy.clearScript}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </Tooltip>
                  )}
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Textarea
              ref={textareaRef}
              aria-label={copy.untitledSpeech}
              value={text}
              onChange={(event) => onTextChange(event.target.value)}
              onBlur={(event) => {
                savedRange.current = {
                  start: event.currentTarget.selectionStart,
                  end: event.currentTarget.selectionEnd,
                  draft: event.currentTarget.value,
                };
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !isGenerating) {
                  event.preventDefault();
                  onSynthesize();
                }
              }}
              className="min-h-[310px] resize-none rounded-none border-0 bg-transparent px-6 py-6 text-base leading-8 shadow-none focus-visible:ring-0"
              spellCheck={false}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--border) px-6 py-3 text-xs text-(--muted-foreground)">
              <span>{copy.renderShortcut}</span>
              <span className="font-mono text-[10px] uppercase tracking-[0.08em]">
                {language === "vi" ? copy.vietnameseDiacritics : copy.englishPronunciation}
              </span>
            </div>
          </CardContent>
          {error && (
            <div className="px-5 pb-5">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
          <div className="border-t border-(--border) bg-(--surface-muted) p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <SectionLabel>{copy.outputPreview}</SectionLabel>
                <h2 className="mt-1 text-base font-semibold">
                  {isGenerating
                    ? copy.rendering
                    : result
                      ? copy.renderedTake
                      : copy.nothingRendered}
                </h2>
              </div>
              {result && !isGenerating && <Badge variant="success">{copy.ready}</Badge>}
            </div>

            {isGenerating ? (
              <div
                role="status"
                className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-(--accent-border) bg-(--surface) px-4 py-6 text-sm text-(--muted-foreground)"
              >
                <div className="flex size-9 items-center justify-center rounded-xl bg-(--accent-soft) text-(--accent)">
                  <LoaderCircle className="size-4 animate-spin" />
                </div>
                <span>{copy.rendering}</span>
                <ElapsedTime />
                <Button variant="ghost" size="sm" onClick={onCancelSynthesis}>
                  <CircleStop data-icon="inline-start" />
                  {copy.cancel}
                </Button>
              </div>
            ) : result ? (
              <div className="mt-4">
                <AudioPlayer
                  audioPath={result.audio_path}
                  format={result.format}
                  sampleRate={activeTake?.provider === "vieneu" ? 48000 : 24000}
                  voiceName={activeTake?.voiceName}
                  copy={copy}
                  onExport={onExport}
                  autoPlay={false}
                />
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-(--border-strong) bg-(--surface) px-4 py-6 text-sm text-(--muted-foreground)">
                <div className="flex size-9 items-center justify-center rounded-xl bg-(--surface-muted) text-(--accent)">
                  <Play className="size-4" />
                </div>
                <span>{copy.generateTake}</span>
              </div>
            )}

            {/* Session Takes History */}
            {takes.length > 0 && (
              <div className="mt-5 border-t border-(--border) pt-4">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-2">
                    <History className="size-3.5 text-(--accent)" />
                    <SectionLabel>{copy.takeHistory}</SectionLabel>
                  </div>
                  <span className="font-mono text-[10px] text-(--muted-foreground)">
                    {takes.length} / {MAX_SESSION_TAKES}
                  </span>
                </div>
                <ToggleGroup
                  multiple={false}
                  value={activeTakeId ? [activeTakeId] : []}
                  onValueChange={(value) => {
                    const selected = takes.find((take) => take.id === value[0]);
                    if (selected) onSelectTake(selected);
                  }}
                  aria-label={copy.takeHistory}
                  className="flex flex-wrap gap-2"
                  spacing={0}
                >
                  {takes.map((take, index) => {
                    const takeNum = takes.length - index;
                    return (
                      <ToggleGroupItem
                        key={take.id}
                        value={take.id}
                        variant="outline"
                        size="sm"
                        className="h-auto gap-2 rounded-xl px-3 py-1.5"
                      >
                        <Play data-icon="inline-start" />
                        <span>
                          {copy.take} #{takeNum}
                        </span>
                        <span className="font-mono text-[10px] uppercase opacity-75">
                          {take.voiceName} · {take.format}
                        </span>
                      </ToggleGroupItem>
                    );
                  })}
                </ToggleGroup>
              </div>
            )}
          </div>
        </Card>
        <Card className="h-fit">
          <CardHeader>
            <div>
              <SectionLabel>{copy.signalPath}</SectionLabel>
              <CardTitle className="mt-2">{copy.shapeTake}</CardTitle>
            </div>
            <SlidersHorizontal className="size-5 text-(--accent)" />
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Quick Provider Switcher */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>{copy.chooseProvider}</Label>
                <Badge
                  variant={
                    providerIsReady(providerStatuses?.[provider]) ? "success" : "destructive"
                  }
                >
                  {providerIsReady(providerStatuses?.[provider]) ? copy.ready : copy.unavailable}
                </Badge>
              </div>
              <div className="rounded-xl border border-(--border) bg-(--surface-muted) p-1">
                <ToggleGroup
                  multiple={false}
                  value={[provider]}
                  onValueChange={(value) => {
                    if (value[0]) onProviderChange(value[0] as ProviderId);
                  }}
                  spacing={0}
                  className="grid w-full grid-cols-2"
                  aria-label={copy.chooseProvider}
                >
                  {(
                    [
                      ["omnivoice", copy.providerOmni],
                      ["vieneu", copy.providerVieNeu],
                    ] as const
                  ).map(([pId, label]) => {
                    const ready = providerIsReady(providerStatuses?.[pId]);
                    return (
                      <ToggleGroupItem
                        key={pId}
                        value={pId}
                        size="sm"
                        disabled={Boolean(providerStatuses) && !ready}
                        title={!ready ? copy.providerNotReadyHint : undefined}
                      >
                        {label}
                      </ToggleGroupItem>
                    );
                  })}
                </ToggleGroup>
              </div>
              {hasUnreadyProvider && (
                <p className="mt-1.5 text-[11px] leading-4 text-(--muted-foreground)">
                  {copy.providerNotReadyHint}
                </p>
              )}
            </div>

            <div>
              <Label>{copy.synthesisLanguage}</Label>
              <div className="mt-2 rounded-xl bg-(--surface-muted) p-1.5">
                <ToggleGroup
                  multiple={false}
                  value={[language]}
                  onValueChange={(value) => {
                    if (value[0]) onLanguageChange(value[0] as Language);
                  }}
                  spacing={0}
                  className="grid w-full grid-cols-2"
                  aria-label={copy.synthesisLanguage}
                >
                  {(["en", "vi"] as Language[]).map((item) => (
                    <ToggleGroupItem key={item} value={item} size="lg">
                      {item === "en" ? copy.english : copy.vietnamese}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </div>
            <div>
              <Label>{copy.voiceSource}</Label>
              <div className="mt-2 space-y-3">
                <Select
                  value={selectedSource}
                  items={voiceItems}
                  onValueChange={(value) => {
                    if (typeof value === "string") onVoiceSelectionChange(value);
                  }}
                >
                  <SelectTrigger aria-label={copy.voiceSource}>
                    <SelectValue placeholder={copy.voiceSource} />
                  </SelectTrigger>
                  <SelectContent>
                    {voiceItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {visibleVoices.length === 0 && presetVoices.length === 0 && (
                  <p className="text-xs leading-5 text-(--muted-foreground)">{copy.noProfiles}</p>
                )}
                {!isOmniVoice && mode === "file" && (
                  <Button
                    variant="secondary"
                    className="w-full justify-start"
                    onClick={onChooseReference}
                    disabled={isGenerating}
                  >
                    <FolderOpen className="size-4 text-(--accent)" />
                    <span className="truncate">
                      {refAudio ? fileName(refAudio) : copy.chooseReference}
                    </span>
                  </Button>
                )}
              </div>
            </div>
            <Separator />
            {isOmniVoice && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="speed">{copy.speed}</Label>
                  <div className="flex items-center gap-1.5">
                    <ToggleGroup
                      multiple={false}
                      value={speedPresets
                        .filter((preset) => Math.abs(speed - preset) < 0.04)
                        .map(String)}
                      onValueChange={(value) => {
                        if (value[0]) onSpeedChange(Number(value[0]));
                      }}
                      aria-label={copy.speed}
                      spacing={1}
                    >
                      {speedPresets.map((preset) => (
                        <ToggleGroupItem
                          key={preset}
                          value={String(preset)}
                          variant="outline"
                          size="sm"
                          className="font-mono"
                        >
                          {preset}×
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                    <span className="ml-1 rounded-md bg-(--surface-muted) px-2 py-1 font-mono text-xs font-semibold">
                      {speed.toFixed(2)}×
                    </span>
                  </div>
                </div>
                <input
                  id="speed"
                  aria-label={copy.speed}
                  type="range"
                  min="0.25"
                  max="2"
                  step="0.05"
                  value={speed}
                  onChange={(event) => onSpeedChange(Number(event.target.value))}
                  className="w-full accent-(--accent)"
                />
              </div>
            )}
            <div>
              <Label>{copy.outputFormat}</Label>
              <div className="mt-2 rounded-xl bg-(--surface-muted) p-1.5">
                <ToggleGroup
                  multiple={false}
                  value={[format]}
                  onValueChange={(value) => {
                    if (value[0]) onFormatChange(value[0] as AudioFormat);
                  }}
                  spacing={0}
                  className="grid w-full grid-cols-2"
                  aria-label={copy.outputFormat}
                >
                  {(["wav", "mp3"] as AudioFormat[]).map((item) => (
                    <ToggleGroupItem
                      key={item}
                      value={item}
                      size="lg"
                      className="font-mono uppercase"
                    >
                      {item}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </div>
            {isOmniVoice && (
              <Disclosure
                title={copy.advancedSettings}
                actions={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => onAdvancedChange(DEFAULT_ADVANCED)}
                    title={copy.resetDefaults}
                    aria-label={copy.resetDefaults}
                  >
                    <RotateCcw />
                  </Button>
                }
              >
                <div className="space-y-4">
                  <p className="text-xs leading-5 text-(--muted-foreground)">
                    {copy.advancedSettingsDescription}
                  </p>
                  <div>
                    <SectionLabel>{copy.qualityGroup}</SectionLabel>
                    <div className="mt-2.5 grid grid-cols-2 gap-3">
                      <AdvancedNumberField
                        label={copy.diffusionSteps}
                        value={advanced.steps}
                        min="1"
                        step="1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ steps: value })}
                      />
                      <AdvancedNumberField
                        label={copy.guidanceScale}
                        value={advanced.guidance_scale}
                        min="0"
                        step="0.1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ guidance_scale: value })}
                      />
                      <AdvancedNumberField
                        label={copy.tShift}
                        value={advanced.t_shift}
                        min="0"
                        step="0.1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ t_shift: value })}
                      />
                      <AdvancedNumberField
                        label={copy.layerPenaltyFactor}
                        value={advanced.layer_penalty_factor}
                        min="0"
                        step="0.1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ layer_penalty_factor: value })}
                      />
                      <AdvancedNumberField
                        label={copy.positionTemperature}
                        value={advanced.position_temperature}
                        min="0"
                        step="0.1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ position_temperature: value })}
                      />
                      <AdvancedNumberField
                        label={copy.classTemperature}
                        value={advanced.class_temperature}
                        min="0"
                        step="0.1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ class_temperature: value })}
                      />
                    </div>
                  </div>
                  <div>
                    <SectionLabel>{copy.chunkingGroup}</SectionLabel>
                    <div className="mt-2.5 grid grid-cols-2 gap-3">
                      <AdvancedNumberField
                        label={copy.fixedDuration}
                        value={advanced.duration}
                        min="0.1"
                        step="0.1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ duration: value })}
                      />
                      <AdvancedNumberField
                        label={copy.chunkDuration}
                        value={advanced.audio_chunk_duration}
                        min="0.1"
                        step="0.1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ audio_chunk_duration: value })}
                      />
                      <AdvancedNumberField
                        label={copy.chunkThreshold}
                        value={advanced.audio_chunk_threshold}
                        min="0.1"
                        step="0.1"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ audio_chunk_threshold: value })}
                      />
                      <AdvancedNumberField
                        label={copy.padDuration}
                        value={advanced.pad_duration}
                        min="0"
                        step="0.05"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ pad_duration: value })}
                      />
                      <AdvancedNumberField
                        label={copy.fadeDuration}
                        value={advanced.fade_duration}
                        min="0"
                        step="0.05"
                        disabled={isGenerating}
                        onChange={(value) => onAdvancedChange({ fade_duration: value })}
                      />
                    </div>
                  </div>
                  <FieldSet className="grid grid-cols-2 gap-2 border-t border-(--border) pt-3">
                    <FieldLegend variant="label" className="sr-only">
                      {copy.advancedSettings}
                    </FieldLegend>
                    {(
                      [
                        ["denoise", copy.denoise],
                        ["preprocess_prompt", copy.preprocessPrompt],
                        ["postprocess_output", copy.postprocessOutput],
                        ["normalize_text", copy.normalizeText],
                      ] as const
                    ).map(([key, label]) => (
                      <Field key={key} orientation="horizontal" className="items-center gap-2">
                        <Checkbox
                          id={`advanced-${key}`}
                          checked={advanced[key]}
                          disabled={isGenerating}
                          onCheckedChange={(checked) =>
                            onAdvancedChange({ [key]: checked === true })
                          }
                        />
                        <FieldLabel
                          htmlFor={`advanced-${key}`}
                          className="cursor-pointer text-xs normal-case tracking-normal text-muted-foreground"
                        >
                          {label}
                        </FieldLabel>
                      </Field>
                    ))}
                  </FieldSet>
                </div>
              </Disclosure>
            )}
            {!isOmniVoice && (
              <Disclosure
                title={copy.vieneuAdvancedSettings}
                actions={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => onVieNeuAdvancedChange(DEFAULT_VIENEU)}
                    title={copy.resetDefaults}
                    aria-label={copy.resetDefaults}
                  >
                    <RotateCcw />
                  </Button>
                }
              >
                <div className="space-y-4">
                  <p className="text-xs leading-5 text-(--muted-foreground)">
                    {copy.vieneuAdvancedSettingsDescription}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <AdvancedNumberField
                      label={copy.vieneuTemperature}
                      value={vieneuAdvanced.temperature}
                      min="0"
                      step="0.1"
                      disabled={isGenerating}
                      onChange={(value) => onVieNeuAdvancedChange({ temperature: value })}
                    />
                    <AdvancedNumberField
                      label={copy.vieneuTopK}
                      value={vieneuAdvanced.top_k}
                      min="1"
                      step="1"
                      disabled={isGenerating}
                      onChange={(value) => onVieNeuAdvancedChange({ top_k: value })}
                    />
                    <AdvancedNumberField
                      label={copy.vieneuTopP}
                      value={vieneuAdvanced.top_p}
                      min="0.01"
                      max="1"
                      step="0.01"
                      disabled={isGenerating}
                      onChange={(value) => onVieNeuAdvancedChange({ top_p: value })}
                    />
                    <AdvancedNumberField
                      label={copy.vieneuRepetitionPenalty}
                      value={vieneuAdvanced.repetition_penalty}
                      min="0.01"
                      step="0.05"
                      disabled={isGenerating}
                      onChange={(value) => onVieNeuAdvancedChange({ repetition_penalty: value })}
                    />
                    <AdvancedNumberField
                      label={copy.vieneuRepetitionWindow}
                      value={vieneuAdvanced.repetition_window}
                      min="0"
                      step="1"
                      disabled={isGenerating}
                      onChange={(value) => onVieNeuAdvancedChange({ repetition_window: value })}
                    />
                    <AdvancedNumberField
                      label={copy.vieneuSeed}
                      value={vieneuAdvanced.seed}
                      min="0"
                      step="1"
                      disabled={isGenerating}
                      onChange={(value) => onVieNeuAdvancedChange({ seed: value })}
                    />
                  </div>
                  <FieldSet className="border-t border-(--border) pt-3">
                    <FieldLegend variant="label" className="sr-only">
                      {copy.vieneuAdvancedSettings}
                    </FieldLegend>
                    <Field orientation="horizontal" className="items-center gap-2">
                      <Checkbox
                        id="vieneu-do-sample"
                        checked={vieneuAdvanced.do_sample}
                        disabled={isGenerating}
                        onCheckedChange={(checked) =>
                          onVieNeuAdvancedChange({ do_sample: checked === true })
                        }
                      />
                      <FieldLabel
                        htmlFor="vieneu-do-sample"
                        className="cursor-pointer text-xs normal-case tracking-normal text-muted-foreground"
                      >
                        {copy.vieneuSampling}
                      </FieldLabel>
                    </Field>
                  </FieldSet>
                </div>
              </Disclosure>
            )}
            {isOmniVoice && advancedError && <ErrorMessage>{advancedError}</ErrorMessage>}
            {!isOmniVoice && vieneuAdvancedError && (
              <ErrorMessage>{vieneuAdvancedError}</ErrorMessage>
            )}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-(--border) px-3 py-2 font-mono text-[9px] uppercase tracking-[0.08em] text-(--muted-foreground)">
              <span>
                {copy.device} · {provider === "vieneu" ? "48 kHz" : "24 kHz"}
              </span>
              <span>{providerStatuses?.[provider]?.backend?.toUpperCase() ?? "—"}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export { WorkspaceView };
