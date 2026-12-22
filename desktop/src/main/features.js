"use strict";
const { checkPage, sslDaysLeft } = require("./sites");
const { siteTargets, problemsToAnnounce, checkDue, checkTargets } = require("./clientsites");
const { nudgeDue, WEEKLY_HREF } = require("./schedule");
const { quickOptions } = require("./quickadd");

const OPTIONS_TTL_MS = 5 * 60_000;
const TICK_MS = 5 * 60_000;

/**
 * The background jobs added with the owner cockpit: client site checks, the Monday nudge and the
 * quick-add option lists. `deps` = { osApi, settings, notify(title, body, href?), send(channel, payload) }.
 */
function createFeatures(deps) {
  const { osApi, settings, notify, send } = deps;

  // ------------------------------------------------ client site checks (every 6 hours)
  let sites = { checkedAt: "", error: "", results: [] };
  let announced = new Set();
  let checking = null;

  async function runSiteChecks() {
    try {
      const [domains, ssl] = await Promise.all([osApi("GET", "/api/os/renewals?kind=Domain"), osApi("GET", "/api/os/renewals?kind=SSL")]);
      const results = await checkTargets(siteTargets([...(domains || []), ...(ssl || [])]), { checkPage, sslDaysLeft });
      const { fresh, announced: next } = problemsToAnnounce(results, announced);
      announced = next;
      fresh.slice(0, 5).forEach((p) => notify(p.title, p.body));
      sites = { checkedAt: new Date().toISOString(), error: "", results };
    } catch (error) {
      // 403 = this role has no care access; the panel says so instead of retrying loudly.
      const message = error.status === 403 ? "Your Cubic OS role cannot see the client asset register." : error.message;
      sites = { ...sites, error: message };
    }
    send("desk:client-sites", sites);
    return sites;
  }

  function checkSites() {
    if (!checking) checking = runSiteChecks().finally(() => (checking = null));
    return checking;
  }

  // ------------------------------------------------ Monday 09:00 IST weekly review nudge
  function nudgeTick(now = new Date()) {
    const s = settings.get();
    if (!s.weeklyNudge) return;
    // First run: start counting from now, so installing the app on a Thursday does not nudge at once.
    if (!s.lastNudgeAt) return settings.update({ lastNudgeAt: now.toISOString() });
    if (!nudgeDue(s.lastNudgeAt, now)) return;
    settings.update({ lastNudgeAt: now.toISOString() });
    notify("Weekly review ready", "Ten minutes on last week's numbers and the one decision.", WEEKLY_HREF);
  }

  // ------------------------------------------------ quick-add lists (projects, accounts)
  let options = { at: 0, projects: [], clients: [] };

  async function refreshOptions() {
    try {
      options = { at: Date.now(), ...quickOptions(await osApi("GET", "/api/os/state")) };
    } catch {
      /* keep the last good lists; the form shows an empty list with a hint */
    }
    return options;
  }

  /** Called on every poll; the state call is heavier than the feed, so it runs at most every 5 minutes. */
  function onPoll() {
    if (Date.now() - options.at >= OPTIONS_TTL_MS) refreshOptions();
  }

  async function getOptions() {
    const fresh = Date.now() - options.at < OPTIONS_TTL_MS ? options : await refreshOptions();
    return { projects: fresh.projects, clients: fresh.clients };
  }

  // ------------------------------------------------ timers
  function tick() {
    nudgeTick();
    if (checkDue(sites.checkedAt)) checkSites();
  }

  /** First run a minute after start (time to sign in), then every 5 minutes; also call on wake. */
  function start() {
    setTimeout(tick, 60_000);
    return setInterval(tick, TICK_MS);
  }

  return {
    start,
    tick,
    onPoll,
    getOptions,
    checkSites,
    siteState: () => sites,
  };
}

module.exports = { createFeatures };
