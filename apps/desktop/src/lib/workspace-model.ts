import type { AudioFormat, ProviderId } from "@/lib/sidecar";

export type TakeItem = {
  id: string;
  timestamp: number;
  provider: ProviderId;
  voiceName: string;
  format: AudioFormat;
  audioPath: string;
  text: string;
};

export const SAMPLE_SCRIPTS = {
  vi: [
    {
      titleKey: "sampleNews" as const,
      text: "Chào mừng quý thính giả đến với bản tin công nghệ của Volo AI. Hôm nay chúng ta sẽ cùng khám phá công nghệ giọng nói AI thế hệ mới hoạt động hoàn toàn offline trên thiết bị của bạn.",
    },
    {
      titleKey: "sampleStory" as const,
      text: "Đêm mùa thu tĩnh lặng, tiếng lá rơi khẽ khàng ngoài hiên vắng. Những công cụ giản dị nhất lại thường tạo nên những điều phi thường.",
    },
    {
      titleKey: "sampleConversation" as const,
      text: "Xin chào bạn, hôm nay thời tiết rất đẹp. Giọng nói bạn đang nghe được tạo trực tiếp với chất lượng cao và tốc độ phản hồi tức thì.",
    },
  ],
  en: [
    {
      titleKey: "sampleNews" as const,
      text: "The quietest tools often do the most important work. Welcome to Volo AI, your private, high-fidelity local voice synthesis studio.",
    },
    {
      titleKey: "sampleStory" as const,
      text: "High in the misty mountains, the ancient library stood silent, waiting for someone to speak the forgotten words into the twilight.",
    },
    {
      titleKey: "sampleConversation" as const,
      text: "Good morning! It's fantastic to have you here. Let's see what kind of creative audio experiences we can shape today.",
    },
  ],
};

export type AdvancedDraft = {
  duration: string;
  steps: string;
  guidance_scale: string;
  t_shift: string;
  position_temperature: string;
  class_temperature: string;
  layer_penalty_factor: string;
  denoise: boolean;
  preprocess_prompt: boolean;
  postprocess_output: boolean;
  audio_chunk_duration: string;
  audio_chunk_threshold: string;
  pad_duration: string;
  fade_duration: string;
  normalize_text: boolean;
};

export type VieNeuDraft = {
  temperature: string;
  top_k: string;
  top_p: string;
  repetition_penalty: string;
  repetition_window: string;
  do_sample: boolean;
  seed: string;
};

export const DEFAULT_ADVANCED: AdvancedDraft = {
  duration: "",
  steps: "16",
  guidance_scale: "2.0",
  t_shift: "0.1",
  position_temperature: "5.0",
  class_temperature: "0.0",
  layer_penalty_factor: "5.0",
  denoise: true,
  preprocess_prompt: true,
  postprocess_output: true,
  audio_chunk_duration: "15.0",
  audio_chunk_threshold: "30.0",
  pad_duration: "0.1",
  fade_duration: "0.1",
  normalize_text: false,
};

export const DEFAULT_VIENEU: VieNeuDraft = {
  temperature: "0.8",
  top_k: "25",
  top_p: "0.95",
  repetition_penalty: "1.2",
  repetition_window: "64",
  do_sample: true,
  seed: "",
};

export const MAX_SESSION_TAKES = 5;

export function estimateSpeechSeconds(text: string, provider: ProviderId, speed: number): number {
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const wordsPerSecond = provider === "vieneu" ? 3.9 : 2.9 * speed;
  return Math.max(1, Math.round(wordCount / wordsPerSecond));
}
