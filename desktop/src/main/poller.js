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

module.exports = { freshItems, unreadCount };
