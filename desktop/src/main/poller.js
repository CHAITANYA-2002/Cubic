"use strict";

/**
 * Picks the activity items that have not been announced yet.
 * `seen` is a Set of item keys already shown; the first poll after start only primes it,
 * so opening the app does not fire a week of old alerts at once.
 */
function freshItems(items, seen, primed) {
  const fresh = items.filter((item) => item && typeof item.key === "string" && !seen.has(item.key));
  fresh.forEach((item) => seen.add(item.key));
  return primed ? fresh : [];
}

/** Items newer than the last time the user opened the bell or the window. */
function unreadCount(items, lastSeenIso) {
  return items.filter((item) => item.at > (lastSeenIso || "")).length;
}

const DUE_KINDS = ["compliance-due", "renewal-due", "sla-breach"];

/**
 * The tray's "Due this week": compliance and renewal reminders and SLA breaches from the latest
 * feed, newest first. Only items that link into Cubic OS are kept, since each one is a menu link.
 */
function dueItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter((item) => item && DUE_KINDS.includes(item.kind) && typeof item.href === "string" && item.href.startsWith("/admin"))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

module.exports = { freshItems, unreadCount, dueItems, DUE_KINDS };
