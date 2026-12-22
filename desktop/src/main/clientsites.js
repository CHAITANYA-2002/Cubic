"use strict";

/**
 * Client site checks: the Domain and SSL rows of the client asset register (GET /api/os/renewals)
 * are checked from this laptop every 6 hours, read-only. These sites never enter settings.sites,
 * so they never get deploy commands.
 */
const CHECK_EVERY_MS = 6 * 3_600_000;
const SSL_WARN_DAYS = 14;
const KINDS = ["Domain", "SSL"];
const HOST_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

/** Only public host names: no localhost, no IP literals, no single-label or .local names. */
function publicHost(host) {
  const h = String(host || "").toLowerCase().replace(/\.$/, "");
  if (!HOST_RE.test(h)) return null;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return null;
  return h;
}

/** The host to check for one asset row: from its link, or its name when the name is a domain. */
function hostOf(row) {
  const url = String(row.url || "").trim();
  if (/^https?:\/\//i.test(url)) {
    try {
      return publicHost(new URL(url).hostname);
    } catch {
      return null;
    }
  }
  return publicHost(String(row.name || "").trim());
}

/** One check target per host, merging every Domain/SSL asset that points at it. */
function siteTargets(rows) {
  const byHost = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || !KINDS.includes(row.kind) || row.status === "Cancelled") continue;
    const host = hostOf(row);
    if (!host) continue;
    const prev = byHost.get(host);
    const url = /^https?:\/\//i.test(String(row.url || "")) ? String(row.url).trim() : `https://${host}`;
    byHost.set(host, {
      host,
      url: prev ? prev.url : url,
      clients: [...new Set([...(prev ? prev.clients : []), String(row.clientName || "")].filter(Boolean))],
      assets: [...(prev ? prev.assets : []), { id: row.id, kind: row.kind, name: String(row.name || ""), nextRenewal: String(row.nextRenewal || "") }],
    });
  }
  return [...byHost.values()].sort((a, b) => a.host.localeCompare(b.host));
}

/** Problems worth a notification for one checked site, each with a stable key. */
function siteProblems(result) {
  const problems = [];
  if (!result.ok) problems.push({ key: `${result.host}:down`, title: `${result.host} is down`, body: result.status ? `It answered ${result.status}.` : "It did not answer." });
  if (typeof result.sslDays === "number" && result.sslDays <= SSL_WARN_DAYS) {
    const body = result.sslDays < 0 ? "The HTTPS certificate has expired." : `The HTTPS certificate expires in ${result.sslDays} day(s).`;
    problems.push({ key: `${result.host}:ssl`, title: `${result.host}: certificate`, body });
  }
  return problems;
}

/**
 * Which problems to announce now. A problem is announced once; when it clears, it can be announced
 * again if it comes back. Returns the problems to show and the new set of announced keys.
 */
function problemsToAnnounce(results, announced) {
  const current = results.flatMap(siteProblems);
  const fresh = current.filter((p) => !announced.has(p.key));
  return { fresh, announced: new Set(current.map((p) => p.key)) };
}

/** True when the last successful check is older than 6 hours (or there was none). */
function checkDue(lastCheckedAt, now = Date.now()) {
  const last = Date.parse(lastCheckedAt || "");
  return !Number.isFinite(last) || now - last >= CHECK_EVERY_MS;
}

/** Checks each target with the given page and certificate checkers, a few at a time. */
async function checkTargets(targets, { checkPage, sslDaysLeft }, concurrency = 4) {
  const results = [];
  for (let i = 0; i < targets.length; i += concurrency) {
    const batch = targets.slice(i, i + concurrency);
    const done = await Promise.all(
      batch.map(async (t) => {
        const [page, sslDays] = await Promise.all([checkPage(t.url), sslDaysLeft(t.host)]);
        return { ...t, ok: page.ok, status: page.status, ms: page.ms, error: page.error || "", sslDays };
      }),
    );
    results.push(...done);
  }
  return results;
}

module.exports = { siteTargets, siteProblems, problemsToAnnounce, checkDue, checkTargets, publicHost, SSL_WARN_DAYS, CHECK_EVERY_MS };
