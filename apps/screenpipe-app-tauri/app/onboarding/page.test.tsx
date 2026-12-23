import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  status: {
    isCompleted: false,
    completedAt: null,
    currentStep: null as string | null,
    recordingAnswer: null as { approved: boolean; at: string } | null,
  },
  completeOnboarding: vi.fn(),
  answerRecording: vi.fn(),
  setOnboardingStep: vi.fn(async () => ({ status: "ok", data: null })),
  showWindow: vi.fn(async () => ({ status: "ok", data: null })),
  toast: vi.fn(),
}));

vi.mock("@/lib/utils/tauri", () => ({
  commands: {
    getOnboardingStatus: async () => ({ status: "ok", data: mocks.status }),
    completeOnboarding: mocks.completeOnboarding,
    answerRecording: mocks.answerRecording,
    setOnboardingStep: mocks.setOnboardingStep,
    setWindowSize: async () => ({ status: "ok", data: null }),
    showWindow: mocks.showWindow,
  },
}));
vi.mock("@/lib/analytics", () => ({ default: { capture: vi.fn() } }));
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/components/onboarding/permissions-step", () => ({
  default: ({ handleNextSlide }: { handleNextSlide: () => void }) => (
    <button onClick={handleNextSlide}>permissions</button>
  ),
}));
vi.mock("@/components/onboarding/engine-startup", () => ({
  default: ({ handleNextSlide }: { handleNextSlide: () => void }) => (
    <button onClick={handleNextSlide}>engine</button>
  ),
}));

import { useOnboarding } from "@/lib/hooks/use-onboarding";
import OnboardingPage from "./page";

const approved = { approved: true, at: "2026-12-23T00:00:00Z" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, "close").mockImplementation(() => {});
  mocks.status = {
    isCompleted: false,
    completedAt: null,
    currentStep: null,
    recordingAnswer: null,
  };
  mocks.completeOnboarding.mockResolvedValue({ status: "ok", data: null });
  mocks.answerRecording.mockResolvedValue({ status: "ok", data: null });
  useOnboarding.setState({ onboardingData: { ...mocks.status }, isLoading: false, error: null });
});

describe("first run", () => {
  it("explains the recording and starts the engine only after the answer", async () => {
    render(<OnboardingPage />);
    fireEvent.click(await screen.findByText("permissions"));

    const start = await screen.findByRole("button", { name: "記録を始める" });
    for (const fact of [/画面の画像/, /音声/, /ストレージ/, /メニューバー/]) {
      expect(screen.getAllByText(fact).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText("engine")).toBeNull();
    expect(mocks.answerRecording).not.toHaveBeenCalled();

    fireEvent.click(start);
    fireEvent.click(await screen.findByText("engine"));
    expect(mocks.answerRecording).toHaveBeenCalledWith(true);
    await waitFor(() => expect(mocks.completeOnboarding).toHaveBeenCalledTimes(1));
    expect(mocks.setOnboardingStep.mock.calls).toEqual([["recording"], ["engine"]]);
  });

  it("finishes without the engine check after 'not now'", async () => {
    render(<OnboardingPage />);
    fireEvent.click(await screen.findByText("permissions"));
    fireEvent.click(await screen.findByRole("button", { name: "今は始めない" }));

    await waitFor(() => expect(mocks.completeOnboarding).toHaveBeenCalledTimes(1));
    expect(mocks.answerRecording).toHaveBeenCalledWith(false);
    expect(screen.queryByText("engine")).toBeNull();
  });

  it("does not go on when the answer cannot be saved", async () => {
    mocks.status.currentStep = "recording";
    mocks.answerRecording.mockResolvedValue({ status: "error", error: "disk full" });
    render(<OnboardingPage />);
    fireEvent.click(await screen.findByRole("button", { name: "記録を始める" }));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledTimes(1));
    expect(mocks.setOnboardingStep).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "記録を始める" })).toBeTruthy();
  });

  it.each(["engine", "pipe", "connect-apps", "connections"])(
    "resumes a saved %s step at the question until it is answered",
    async (step) => {
      mocks.status.currentStep = step;
      const { unmount } = render(<OnboardingPage />);
      expect(await screen.findByRole("button", { name: "記録を始める" })).toBeTruthy();
      unmount();

      mocks.status.recordingAnswer = approved;
      render(<OnboardingPage />);
      expect(await screen.findByText("engine")).toBeTruthy();
    },
  );

  it("says so and stays when the end cannot be saved", async () => {
    mocks.status.currentStep = "engine";
    mocks.status.recordingAnswer = approved;
    mocks.completeOnboarding.mockResolvedValue({ status: "error", error: "disk full" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<OnboardingPage />);
    fireEvent.click(await screen.findByText("engine"));

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("engine")).toBeTruthy();
  });
});

describe("a device that was set up before", () => {
  it("is asked before anything else and then checks the engine", async () => {
    mocks.status.isCompleted = true;
    render(<OnboardingPage />);
    fireEvent.click(await screen.findByRole("button", { name: "記録を始める" }));

    expect(await screen.findByText("engine")).toBeTruthy();
    expect(mocks.showWindow).not.toHaveBeenCalled();
  });

  it("goes to Home when recording was approved", async () => {
    mocks.status.isCompleted = true;
    mocks.status.recordingAnswer = approved;
    render(<OnboardingPage />);
    await waitFor(() => expect(mocks.showWindow).toHaveBeenCalledWith({ Home: { page: null } }));
  });
});
