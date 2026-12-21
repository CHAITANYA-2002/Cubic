"use strict";
/* global desk */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

let state = null;
let running = [];

function showPanel(name) {
  $$(".panel").forEach((p) => (p.hidden = p.id !== `panel-${name}`));
  $$(".nav[data-panel]").forEach((b) => b.classList.toggle("active", b.dataset.panel === name));
  if (name === "sites") loadSites();
  if (name === "backups") loadBackups();
  if (name === "settings") fillSettings();
  if (name === "content") fillContent();
}

function setBadge(unread) {
  const badge = $("#badge");
  badge.hidden = !unread;
  badge.textContent = unread > 99 ? "99+" : String(unread);
}

function log(line) {
  const el = $("#log");
  if (el.dataset.empty !== "no") {
    el.textContent = "";
    el.dataset.empty = "no";
  }
  el.textContent += line;
  el.scrollTop = el.scrollHeight;
}

// ---------------------------------------------------------------- sites

function siteCard(site) {
  return `<article class="card site" id="site-${site.id}">
    <div class="row"><div class="title"><span class="dot" id="dot-${site.id}"></span><h2>${esc(site.name)}</h2></div>
    <button class="link" data-act="live" data-site="${site.id}">${esc(site.url.replace("https://", ""))} ↗</button></div>
    <div id="body-${site.id}" class="muted small">Checking…</div>
    <div class="btns">
      <button class="btn primary" data-act="deploy" data-site="${site.id}">Deploy</button>
      <button class="btn" data-act="pull" data-site="${site.id}">Pull</button>
      <button class="btn" data-act="push" data-site="${site.id}">Push</button>
      <button class="btn ghost" data-act="code" data-site="${site.id}">VS Code</button>
      <button class="btn ghost" data-act="folder" data-site="${site.id}">Folder</button>
    </div>
  </article>`;
}

function renderStatus(id, s) {
  const dot = $(`#dot-${id}`);
  const body = $(`#body-${id}`);
  if (!s) return;
  dot.className = `dot ${s.up ? "up" : "down"}`;
  const slow = s.pages.filter((p) => p.ok && p.ms > 2500).length;
  const pages = s.pages
    .map((p) => `<li class="${p.ok ? "" : "bad"}"><span>${esc(new URL(p.url).pathname)}</span><span>${p.status || "no reply"} · ${p.ms} ms</span></li>`)
    .join("");
  const r = s.repo;
  const repo = !r.available
    ? `<dd class="warn">Repo folder not found. Set it in Settings.</dd>`
    : `<dd>${esc(r.branch)} · ${esc(r.lastCommit)}</dd>`;
  const ssl = s.sslDays === null ? `<span class="warn">unknown</span>` : s.sslDays < 14 ? `<span class="warn">${s.sslDays} days left</span>` : `<span class="good">${s.sslDays} days left</span>`;
  body.className = "";
  body.innerHTML = `
    <dl class="kv">
      <dt>Status</dt><dd>${s.up ? `<span class="good">All ${s.pages.length} pages up</span>` : `<span class="warn">${s.pages.filter((p) => !p.ok).length} page(s) failing</span>`}${slow ? ` · <span class="warn">${slow} slow</span>` : ""}</dd>
      <dt>HTTPS certificate</dt><dd>${ssl}</dd>
      <dt>Code</dt>${repo}
      ${r.available ? `<dt>Not pushed</dt><dd class="${r.ahead ? "warn" : ""}">${r.ahead} commit(s)${r.behind ? ` · <span class="warn">${r.behind} to pull</span>` : ""}</dd>
      <dt>Unsaved changes</dt><dd class="${r.changed ? "warn" : ""}" title="${esc(r.changedFiles.join("\n"))}">${r.changed} file(s)</dd>` : ""}
      <dt>Checked</dt><dd>${new Date(s.checkedAt).toLocaleTimeString("en-IN")}</dd>
    </dl>
    <ul class="pages">${pages}</ul>`;
  setBusy();
}

function setBusy() {
  $$("[data-act=deploy],[data-act=pull],[data-act=push]").forEach((b) => (b.disabled = running.includes(b.dataset.site)));
}

async function loadSites() {
  const sites = state.settings.sites;
  const box = $("#sites");
  if (!box.children.length) box.innerHTML = sites.map(siteCard).join("");
  await Promise.all(sites.map(async (site) => renderStatus(site.id, await desk.siteStatus(site.id))));
}

document.addEventListener("click", async (event) => {
  const btn = event.target.closest("button");
  if (!btn) return;
  try {
    if (btn.dataset.panel) {
      await desk.panel(btn.dataset.panel);
      showPanel(btn.dataset.panel);
    } else if (btn.dataset.act) {
      const { act, site } = btn.dataset;
      if (["deploy", "pull", "push"].includes(act)) {
        const result = await desk.siteRun(site, act);
        if (!result.cancelled) loadSites();
      } else {
        await desk.siteOpen(site, act);
      }
    } else if (btn.dataset.go) {
      await desk.osGo(btn.dataset.go);
      showPanel("os");
    } else if (btn.dataset.open) {
      const [site, what] = btn.dataset.open.split(":");
      await desk.siteOpen(site, what);
    } else if (btn.dataset.file) {
      await desk.siteOpen("portfolio", "file", btn.dataset.file);
    } else if (btn.dataset.backup) {
      const counts = await desk.backupSummary(btn.dataset.backup);
      $("#backup-detail").hidden = false;
      $("#backup-detail-title").textContent = btn.dataset.backup;
      $("#backup-counts").innerHTML = Object.entries(counts).map(([k, v]) => `<div><b>${v}</b>${esc(k)}</div>`).join("");
    } else if (btn.dataset.pick) {
      const folder = await desk.pickFolder();
      if (folder) $(`[name="${btn.dataset.pick}"]`).value = folder;
    }
  } catch (error) {
    alert(error.message || String(error));
  }
});

$("#refresh-sites").addEventListener("click", loadSites);
$("#clear-log").addEventListener("click", () => {
  $("#log").textContent = "";
});
$("#portfolio-deploy").addEventListener("click", async () => {
  await desk.panel("sites");
  showPanel("sites");
  await desk.siteRun("portfolio", "deploy");
  loadSites();
});
// Same window the global Ctrl+Shift+L shortcut opens.
$("#quick").addEventListener("click", () => desk.quickOpen());
$("#retry").addEventListener("click", () => desk.osReload());

// ---------------------------------------------------------------- content

function fillContent() {
  const site = state.settings.sites.find((s) => s.id === "portfolio");
  $("#portfolio-files").innerHTML = (site.contentFiles || [])
    .map((f) => `<li><span><code>${esc(f)}</code> <span class="muted small">${esc(describe(f))}</span></span><button class="btn ghost" data-file="${esc(f)}">Open</button></li>`)
    .join("");
}
function describe(file) {
  if (file.endsWith("portfolio.js")) return "name, contact, experience, skills, metrics";
  if (file.endsWith("showcase.js")) return "projects on the home and work pages";
  if (file.endsWith("caseStudies.js")) return "long case studies";
  if (file.endsWith("labNotes.js")) return "lab / experiment notes";
  return "";
}

// ---------------------------------------------------------------- backups

async function loadBackups() {
  const list = await desk.backupList();
  const last = state.settings.lastBackupAt;
  $("#backup-last").textContent = last ? `Last backup: ${new Date(last).toLocaleString("en-IN")}` : "No backup yet. Sign in to Cubic OS, then press Back up now.";
  $("#backups").innerHTML = list.length
    ? list.map((f) => `<tr><td>${esc(f.name)}</td><td>${(f.size / 1024).toFixed(0)} KB</td><td class="right"><button class="link" data-backup="${esc(f.name)}">What's inside</button></td></tr>`).join("")
    : `<tr><td colspan="3" class="muted">No backups yet.</td></tr>`;
}
$("#backup-now").addEventListener("click", async (e) => {
  e.target.disabled = true;
  const res = await desk.backupNow();
  e.target.disabled = false;
  state = await desk.state();
  if (!res.ok) alert(`Backup failed: ${res.error}`);
  loadBackups();
});
$("#backup-folder").addEventListener("click", () => desk.backupFolder());

// ---------------------------------------------------------------- settings

function fillSettings() {
  const s = state.settings;
  const f = $("#settings-form");
  f.osUrl.value = s.osUrl;
  f.pollSeconds.value = s.pollSeconds;
  f.startAtLogin.checked = s.startAtLogin;
  f.backupDir.value = s.backupDir;
  f.backupKeep.value = s.backupKeep;
  f["repo-cubic"].value = s.sites.find((x) => x.id === "cubic").repo;
  f["repo-portfolio"].value = s.sites.find((x) => x.id === "portfolio").repo;
  $("#version").textContent = `Cubic Desk ${state.version}`;
}
$("#settings-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const f = event.target;
  const next = await desk.saveSettings({
    osUrl: f.osUrl.value.trim(),
    pollSeconds: Number(f.pollSeconds.value),
    startAtLogin: f.startAtLogin.checked,
    backupDir: f.backupDir.value.trim(),
    backupKeep: Number(f.backupKeep.value),
    sites: [
      { id: "cubic", repo: f["repo-cubic"].value.trim() },
      { id: "portfolio", repo: f["repo-portfolio"].value.trim() },
    ],
  });
  state.settings = next;
  $("#settings-msg").textContent = "Saved.";
  setTimeout(() => ($("#settings-msg").textContent = ""), 2500);
  fillSettings();
});

// ---------------------------------------------------------------- events

desk.on("desk:panel", showPanel);
desk.on("desk:activity", ({ unread }) => setBadge(unread));
desk.on("desk:log", ({ line }) => log(line));
desk.on("desk:running", (ids) => {
  running = ids;
  setBusy();
});
desk.on("desk:os-offline", () => ($("#offline").hidden = false));
desk.on("desk:backup", async () => {
  state = await desk.state();
  if (!$("#panel-backups").hidden) loadBackups();
});

(async () => {
  state = await desk.state();
  running = state.running;
  setBadge(state.unread);
  showPanel(state.panel);
  // Sites are checked every 10 minutes in the background view too.
  setInterval(() => !$("#panel-sites").hidden && loadSites(), 10 * 60_000);
})();
