// Display formatting for the rewind timeline's time markers. Extracted from
// timeline.tsx so the exact strings the timeline renders can be unit-tested
// with fixed datetimes.
import { format } from "date-fns";
import { ja } from "date-fns/locale";

/** Hour marker label shown along the timeline ruler. Japanese ordering
 *  (午前/午後 first, then the hour) requires the era token up front. The
 *  locale is passed explicitly so the label is Japanese even before the
 *  app-wide date-fns default is applied. */
export function formatTimelineHourMarker(date: Date): string {
  return format(date, "ah時", { locale: ja });
}

/** Clock label for the hovered chat-conversation popover. */
export function formatTimelineClock(date: Date): string {
  return format(date, "ah時mm分", { locale: ja });
}
