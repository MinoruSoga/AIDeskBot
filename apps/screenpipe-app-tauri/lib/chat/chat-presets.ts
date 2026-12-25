import type { SuggestionPreset } from "@/lib/suggestion-request";

export const NVIDIA_TRIAL_PRESET_ID = "nvidia-trial";

/**
 * The presets a chat can use. A development build started for the NVIDIA trial
 * uses the trial alone, as the proposals do. The app reads the key of the trial
 * from its own environment, so the preset carries none.
 */
export function chatPresets<Preset>(
  saved: Preset[] | null | undefined,
  trial: SuggestionPreset | null,
): Preset[] {
  if (!trial) return saved ?? [];
  return [
    {
      id: NVIDIA_TRIAL_PRESET_ID,
      provider: "nvidia",
      model: trial.model,
      url: "",
      prompt: "",
      defaultPreset: true,
      maxContextChars: 512_000,
    } as unknown as Preset,
  ];
}
