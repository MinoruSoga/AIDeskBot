import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useTimelineSelection } from "@/lib/hooks/use-timeline-selection";
import { TimelineSelectionToolbar } from "../timeline-selection-toolbar";

const { forgetFrames, localFetch, toast } = vi.hoisted(() => ({
	forgetFrames: vi.fn(),
	localFetch: vi.fn(),
	toast: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ localFetch }));
vi.mock("@/components/ui/use-toast", () => ({ toast }));
vi.mock("@/lib/analytics", () => ({ default: { capture: vi.fn() } }));
vi.mock("@/lib/hooks/use-timeline-store", () => ({ forgetFrames }));
vi.mock("@/components/pipe-ai-icon", () => ({ PipeAIIcon: () => null }));

const deleteSelection = async () => {
	useTimelineSelection.getState().setSelectionRange({
		start: new Date("2026-12-23T01:00:00.100Z"),
		end: new Date("2026-12-23T01:05:00.200Z"),
		frameIds: ["1", "2"],
	});
	render(<TimelineSelectionToolbar anchorRect={{ x: 0, y: 0, width: 10 }} />);
	fireEvent.click(screen.getByTitle("選択範囲を削除"));
	fireEvent.click(await screen.findByText("完全に削除"));
	await waitFor(() => expect(toast).toHaveBeenCalled());
};

describe("deleting a range on the timeline", () => {
	beforeEach(() => {
		localFetch.mockReset();
		toast.mockReset();
	});

	it("asks for the picture files to go too", async () => {
		localFetch.mockResolvedValue(new Response(JSON.stringify({ frames_deleted: 2 })));
		await deleteSelection();
		const [path, init] = localFetch.mock.calls[0];
		expect(path).toBe("/data/delete-range");
		expect(JSON.parse(init.body)).toMatchObject({
			start: "2026-12-23T01:00:00.100Z",
			local_only: true,
		});
	});

	it("reaches the newest selected frame, recorded within the last millisecond", async () => {
		localFetch.mockResolvedValue(new Response(JSON.stringify({ frames_deleted: 2 })));
		await deleteSelection();
		const end = "2026-12-23T01:05:00.201Z";
		expect(JSON.parse(localFetch.mock.calls[0][1].body).end).toBe(end);
		await waitFor(() =>
			expect(forgetFrames).toHaveBeenCalledWith(new Date("2026-12-23T01:00:00.100Z"), new Date(end)),
		);
	});

	it("says why nothing was deleted", async () => {
		localFetch.mockResolvedValue(
			new Response(JSON.stringify({ error: "理由" }), { status: 500 }),
		);
		await deleteSelection();
		expect(toast.mock.calls[0][0]).toMatchObject({
			title: "削除に失敗しました",
			description: "理由",
		});
	});
});
