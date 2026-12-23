import type { AIPreset, Settings } from "@/lib/hooks/use-settings";
import type { User } from "@/lib/utils/tauri";

/**
 * What the old Screenpipe service left in the settings store: an account, cloud
 * AI presets and the cloud live-transcription choice. The saved data is kept,
 * but nothing in the app may use it.
 */
export const NO_ACCOUNT: User = {
  id: null,
  name: null,
  email: null,
  image: null,
  token: null,
  clerk_id: null,
  api_key: null,
  credits: null,
  stripe_connected: null,
  stripe_account_status: null,
  github_username: null,
  bio: null,
  website: null,
  contact: null,
  cloud_subscribed: null,
  credits_balance: null,
  app_entitled: null,
  subscription_plan: null,
  entitlement: null,
};

/** Records may be sent only to these two, with the user's own API key. */
const isUsable = ({ provider }: { provider: string }) =>
  provider === "openai" || provider === "anthropic";

/** Presets the app may use. One of them is always the default. */
export function usablePresets(saved: AIPreset[] | null | undefined): AIPreset[] {
  const usable = (saved ?? []).filter(isUsable);
  if (usable.length === 0 || usable.some((preset) => preset.defaultPreset)) return usable;
  return usable.map((preset, index) => ({ ...preset, defaultPreset: index === 0 }));
}

/** Carries the hidden presets over when the visible list is saved. */
export function withHiddenPresets(
  next: AIPreset[],
  saved: AIPreset[] | null | undefined,
): AIPreset[] {
  const ids = new Set(next.map((preset) => preset.id));
  const hidden = (saved ?? [])
    .filter((preset) => !isUsable(preset) && !ids.has(preset.id))
    .map((preset) => ({ ...preset, defaultPreset: false }));
  return [...next, ...hidden];
}

export function withoutOldService(saved: Settings): Settings {
  return {
    ...saved,
    user: NO_ACCOUNT,
    aiPresets: usablePresets(saved.aiPresets as AIPreset[]) as Settings["aiPresets"],
    meetingLiveTranscriptionProvider:
      saved.meetingLiveTranscriptionProvider === "screenpipe-cloud"
        ? "selected-engine"
        : saved.meetingLiveTranscriptionProvider,
  } as Settings;
}
