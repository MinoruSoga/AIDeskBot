import { describe, expect, it } from "vitest";
import { chatPresets, NVIDIA_TRIAL_PRESET_ID } from "@/lib/chat/chat-presets";
import type { AIPreset } from "@/lib/hooks/use-settings";

const saved = [
  { id: "a", provider: "anthropic", model: "m", url: "", prompt: "", defaultPreset: true },
] as unknown as AIPreset[];

describe("the presets of a chat", () => {
  it("are the saved ones", () => {
    expect(chatPresets(saved, null)).toBe(saved);
    expect(chatPresets(undefined, null)).toEqual([]);
  });

  it("are the NVIDIA trial alone when a development build was started for it", () => {
    // Not a real key: a marker that must not come out again.
    const marker = ["value", "from", "the", "environment"].join("-");
    const presets = chatPresets(saved, {
      provider: "nvidia",
      name: "NVIDIA（試験用）",
      host: "integrate.api.nvidia.com",
      model: "meta/llama",
      apiKey: marker,
    });

    expect(presets).toHaveLength(1);
    expect(presets[0]).toMatchObject({
      id: NVIDIA_TRIAL_PRESET_ID,
      provider: "nvidia",
      model: "meta/llama",
      defaultPreset: true,
    });
    // The app reads the key from its own environment.
    expect(JSON.stringify(presets)).not.toContain(marker);
  });
});
