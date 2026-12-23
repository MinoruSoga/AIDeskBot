import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
const panel = vi.hoisted(() => (name: string) => () => name);

vi.mock("next/navigation", () => {
  const router = { push };
  return { useRouter: () => router };
});
vi.mock("@tauri-apps/api/event", () => ({ emit: async () => {}, listen: async () => () => {} }));
vi.mock("@/lib/utils/tauri", () => ({ commands: {} }));
vi.mock("@/lib/api", () => ({ localFetch: async () => new Response("[]") }));
vi.mock("@/lib/hooks/use-settings", () => {
  const settings = { disabledShortcuts: [] };
  return { useSettings: () => ({ settings, updateSettings: async () => {} }) };
});
vi.mock("@/lib/hooks/use-is-fullscreen", () => ({ useIsFullscreen: () => false }));
vi.mock("@/lib/hooks/use-enterprise-policy", () => {
  const policy = {
    isSectionHidden: () => false,
    isSettingLocked: () => false,
    needsLicenseKey: false,
    submitLicenseKey: async () => {},
  };
  return { useEnterprisePolicy: () => policy };
});
vi.mock("@/app/shortcut-reminder/use-overlay-data", () => ({ useOverlayData: () => ({}) }));
vi.mock("@/lib/stores/pi-event-router", () => ({ mountPiEventRouter: async () => () => {} }));
vi.mock("@/components/standalone-chat", () => ({ StandaloneChat: panel("chat panel") }));
vi.mock("@/components/chat-sidebar", () => ({
  ChatSidebar: () => null,
  CollapsedChatSidebarButton: () => null,
}));
vi.mock("@/components/chat/chat-history-view", () => ({ ChatHistoryView: panel("history panel") }));
vi.mock("@/components/improvement-suggestions", () => ({
  ImprovementSuggestions: panel("suggestions panel"),
}));
vi.mock("@/components/rewind/timeline", () => ({ default: panel("timeline panel") }));
vi.mock("@/components/notification-bell", () => ({ NotificationBell: () => null }));
vi.mock("@/components/update-banner", () => ({ UpdateBanner: () => null }));
vi.mock("@/components/enterprise-license-prompt", () => ({ EnterpriseLicensePrompt: () => null }));
vi.mock("@/components/settings/shortcut-section", () => ({ default: panel("shortcuts panel") }));
vi.mock("@/components/settings/ai-presets", () => ({ AIPresets: panel("ai panel") }));
vi.mock("@/components/settings/recording-settings", () => ({
  RecordingSettings: panel("recording panel"),
}));
vi.mock("@/components/settings/general-settings", () => ({ default: panel("general panel") }));
vi.mock("@/components/settings/display-section", () => ({ DisplaySection: panel("display panel") }));
vi.mock("@/components/settings/privacy-section", () => ({ PrivacySection: panel("privacy panel") }));
vi.mock("@/components/settings/storage-section", () => ({ StorageSection: panel("storage panel") }));
vi.mock("@/components/settings/notifications-settings", () => ({
  NotificationsSettings: panel("notifications panel"),
}));

import HomePage from "./home/page";
import SettingsPage from "./settings/page";

const open = (page: React.ReactElement, section: string) =>
  render(<NuqsTestingAdapter searchParams={{ section }}>{page}</NuqsTestingAdapter>);

const REMOVED = [
  "pipes", "help", "feedback", "memories", "connections", "meetings",
  "account", "team", "referral", "usage", "speakers",
];

describe("the URL of a removed screen", () => {
  beforeEach(() => push.mockClear());

  it.each(REMOVED)("opens the chat on the home page: %s", (section) => {
    open(<HomePage />, section);

    expect(screen.getByText("chat panel")).not.toHaveClass("hidden");
    expect(screen.queryByText(/(history|suggestions|timeline) panel/)).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it.each(REMOVED)("opens the display settings on the settings page: %s", (section) => {
    open(<SettingsPage />, section);

    expect(screen.getByText("display panel")).toBeInTheDocument();
  });

  it.each(["disk-usage", "cloud-archive", "cloud-sync"])("opens the storage settings: %s", async (section) => {
    open(<HomePage />, section);

    await waitFor(() => expect(push).toHaveBeenCalledWith("/settings?section=storage"));
  });

  it("does not affect the screens that stay", () => {
    open(<HomePage />, "timeline");

    expect(screen.getByText("timeline panel")).toBeInTheDocument();
    expect(screen.getByText("chat panel")).toHaveClass("hidden");
  });
});
