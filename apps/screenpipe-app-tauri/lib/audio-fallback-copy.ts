// Display copy for the recording-settings audio-engine fallback warning.
// Extracted from recording-settings.tsx so the exact strings the settings
// page renders can be unit-tested without mounting the component tree.

export type AudioEngineFallbackReason =
  | "notLoggedIn"
  | "notSubscribed"
  | "missingDeepgramKey";

export const getAudioFallbackMessage = (reason: AudioEngineFallbackReason) => {
  switch (reason) {
    case "notLoggedIn":
      return "ログインしていないため、音声はローカルで文字起こしされます。";
    case "notSubscribed":
      return "Screenpipe Cloud の有効なサブスクリプションがないため、音声はローカルで文字起こしされます。";
    case "missingDeepgramKey":
      return "Deepgram に API キーが設定されていないため、音声はローカルで文字起こしされます。";
  }
};
