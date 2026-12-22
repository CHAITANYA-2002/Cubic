"use strict";

/**
 * The Monday weekly-review nudge: 09:00 India time (UTC+05:30, no daylight saving), whatever
 * time zone the laptop is set to.
 */
const IST_OFFSET_MS = (5 * 60 + 30) * 60_000;
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const NUDGE_HOUR = 9;
const WEEKLY_HREF = "/admin/reports?view=weekly";

/** The latest Monday 09:00 IST at or before `now`, as a Date. */
function lastNudgeSlot(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS); // read the UTC fields as IST wall-clock time
  const sinceMonday = (ist.getUTCDay() + 6) % 7; // Monday = 0
  const mondayNineIst = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - sinceMonday, NUDGE_HOUR);
  const slot = mondayNineIst - IST_OFFSET_MS;
  return new Date(slot > now.getTime() ? slot - WEEK_MS : slot);
}

/** The next Monday 09:00 IST strictly after `now`. */
function nextNudgeSlot(now = new Date()) {
  return new Date(lastNudgeSlot(now).getTime() + WEEK_MS);
}

/**
 * True when this week's nudge has not been shown yet. If the laptop was off or asleep at 09:00,
 * the nudge shows the first time the app checks after that, once.
 */
function nudgeDue(lastNudgeAt, now = new Date()) {
  const last = Date.parse(lastNudgeAt || "");
  return !Number.isFinite(last) || last < lastNudgeSlot(now).getTime();
}

module.exports = { lastNudgeSlot, nextNudgeSlot, nudgeDue, WEEKLY_HREF };
