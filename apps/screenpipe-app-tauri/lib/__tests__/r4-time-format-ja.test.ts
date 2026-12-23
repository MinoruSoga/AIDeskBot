import { describe, expect, it } from "vitest";
import { formatTimelineClock, formatTimelineHourMarker } from "../utils/timeline-format";

// R4: the timeline must render Japanese time. Fixed datetimes are passed
// through the exact functions the display calls — the tests do not reconstruct
// locale or format logic themselves.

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
