import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bucketByRelativeDay,
  formatDuration,
  formatRowStamp,
  titleFromApp,
  type MeetingRecord,
} from "../utils/meeting-format";
import { formatTimelineClock, formatTimelineHourMarker } from "../utils/timeline-format";
import { formatStartsIn } from "../utils/calendar";

// R4: timeline and meeting surfaces must render Japanese time, duration and
// dates. Fixed datetimes are passed through the exact functions the display
// calls — the tests do not reconstruct locale or format logic themselves.

function meeting(over: Partial<MeetingRecord>): MeetingRecord {
  return {
    id: 1,
    meeting_start: "2025-06-15T10:00:00Z",
    meeting_end: null,
    meeting_app: "zoom",
    title: null,
    attendees: null,
    note: null,
    detection_source: "test",
    created_at: "2025-06-15T10:00:00Z",
    ...over,
  };
}

describe("formatDuration (meeting duration display)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-15T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("formats a finished 90-minute meeting as 1時間30分", () => {
    expect(formatDuration("2025-06-15T10:00:00Z", "2025-06-15T11:30:00Z")).toBe("1時間30分");
  });

  it("formats sub-hour and exact-hour durations in Japanese", () => {
    expect(formatDuration("2025-06-15T10:00:00Z", "2025-06-15T10:45:00Z")).toBe("45分");
    expect(formatDuration("2025-06-15T10:00:00Z", "2025-06-15T11:00:00Z")).toBe("1時間");
  });

  it("distinguishes in-progress meetings in Japanese", () => {
    expect(formatDuration("2025-06-15T11:00:00Z", null)).toBe("進行中");
  });

  it("distinguishes upcoming meetings in Japanese", () => {
    expect(formatDuration("2025-06-15T12:30:00Z", null)).toBe("30分後に開始");
    expect(formatDuration("2025-06-15T12:00:30Z", null)).toBe("1分以内に開始");
  });
});

describe("timeline time markers", () => {
  it("formats a 3pm hour marker as 午後3時", () => {
    expect(formatTimelineHourMarker(new Date(2024, 0, 1, 15, 0))).toBe("午後3時");
  });

  it("formats a 9am hour marker as 午前9時", () => {
    expect(formatTimelineHourMarker(new Date(2024, 0, 1, 9, 0))).toBe("午前9時");
  });

  it("formats the hovered chat clock in Japanese", () => {
    expect(formatTimelineClock(new Date(2024, 0, 1, 15, 5))).toBe("午後3時05分");
  });
});

describe("formatStartsIn (coming-up countdown display)", () => {
  // Fixed `now` is passed through the real display function — no fake timers.
  const now = Date.parse("2025-06-15T12:00:00Z");

  it("labels a starting event in Japanese", () => {
    expect(formatStartsIn("2025-06-15T11:59:00Z", now)).toBe("現在");
  });

  it("counts down minutes and hours in Japanese", () => {
    expect(formatStartsIn("2025-06-15T12:30:00Z", now)).toBe("30分後");
    expect(formatStartsIn("2025-06-15T14:00:00Z", now)).toBe("2時間後");
    expect(formatStartsIn("2025-06-15T14:15:00Z", now)).toBe("2時間15分後");
  });

  it("counts down days in Japanese", () => {
    expect(formatStartsIn("2025-06-18T12:00:00Z", now)).toBe("3日後");
  });
});

describe("past meetings buckets and row stamps", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-15T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it("labels buckets in Japanese while keeping internal keys", () => {
    const rows = bucketByRelativeDay([
      meeting({ id: 1, meeting_start: "2025-06-15T09:00:00Z" }),
      meeting({ id: 2, meeting_start: "2025-06-14T09:00:00Z" }),
      meeting({ id: 3, meeting_start: "2025-06-10T09:00:00Z" }),
      meeting({ id: 4, meeting_start: "2025-05-20T09:00:00Z" }),
      meeting({ id: 5, meeting_start: "2024-12-05T09:00:00Z" }),
    ]);
    expect(rows.map((r) => r.key)).toEqual([
      "today",
      "yesterday",
      "earlier this week",
      "earlier this month",
      "older",
    ]);
    expect(rows.map((r) => r.label)).toEqual([
      "今日",
      "昨日",
      "過去7日間",
      "過去30日間",
      "それ以前",
    ]);
  });

  it("includes a November 28 meeting in the past 30 days on December 10", () => {
    vi.setSystemTime(new Date(2026, 11, 10, 12));
    const novemberMeeting = meeting({
      meeting_start: new Date(2026, 10, 28, 9).toISOString(),
    });

    expect(bucketByRelativeDay([novemberMeeting])).toEqual([
      {
        key: "earlier this month",
        label: "過去30日間",
        meetings: [novemberMeeting],
      },
    ]);
  });

  it("stamps older meetings with Japanese dates regardless of OS locale", () => {
    expect(formatRowStamp("2025-05-20T09:00:00Z", "earlier this month")).toBe("5月20日");
    expect(formatRowStamp("2024-12-05T09:00:00Z", "older")).toBe("24年12月5日");
  });

  it("stamps this-week meetings with the Japanese weekday", () => {
    // 2025-06-10 was a Tuesday.
    expect(formatRowStamp("2025-06-10T09:00:00Z", "earlier this week")).toBe("火");
  });

  it("falls back to a Japanese untitled label", () => {
    expect(titleFromApp("")).toBe("無題の会議");
    expect(titleFromApp("manual")).toBe("無題の会議");
    expect(titleFromApp("Zoom")).toBe("zoom");
  });
});
