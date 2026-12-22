"use strict";
const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow, WebContentsView, Tray, Menu, Notification, ipcMain, shell, session, globalShortcut, nativeImage, dialog, safeStorage } = require("electron");
const { Settings } = require("./settings");
const { siteStatus, runSteps, isRepo, GIT_ACTIONS } = require("./sites");
const { freshItems, unreadCount, dueItems } = require("./poller");
const { writeBackup, listBackups, summarize, summarizeBackup, backupDue } = require("./backup");
const { encryptText } = require("./vault");
const { PassphraseStore } = require("./keystore");
const { buildQuickAdd, localDate } = require("./quickadd");
const { createFeatures } = require("./features");

const RENDERER = path.join(__dirname, "..", "renderer");
const SIDEBAR = 76;
const PARTITION = "persist:cubic-os";

let settings;
let passphrases;
let features;
let win = null;
let osView = null;
let quickWin = null;
let tray = null;
let activePanel = "os";
let pollTimer = null;
let latestActivity = [];
const announced = new Set();
let primed = false;
const running = new Set();
let quitting = false;

// ---------------------------------------------------------------- single instance

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => showWindow());
}

const osSession = () => session.fromPartition(PARTITION);
const osOrigin = () => settings.get().osUrl;

/** Calls the Cubic OS API with the signed-in session's cookie. */
async function osApi(method, pathname, body) {
  const res = await osSession().fetch(osOrigin() + pathname, {
    method,
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const message = data && data.message ? data.message : `Request failed (${res.status})`;
    const error = new Error(res.status === 401 ? "Not signed in to Cubic OS. Open the Cubic OS tab and sign in." : message);
    error.status = res.status;
    throw error;
  }
  return data;
}

// ---------------------------------------------------------------- windows

function layout() {
  if (!win || !osView) return;
  const [width, height] = win.getContentSize();
  osView.setBounds({ x: SIDEBAR, y: 0, width: Math.max(0, width - SIDEBAR), height });
  osView.setVisible(activePanel === "os");
}

function isOsUrl(url) {
  try {
    return new URL(url).origin === new URL(osOrigin()).origin;
  } catch {
    return false;
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    title: "Cubic Desk",
    backgroundColor: "#0B0B0C",
    icon: path.join(RENDERER, "icon.png"),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(path.join(RENDERER, "shell.html"));

  osView = new WebContentsView({
    webPreferences: { partition: PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  osView.setBackgroundColor("#0B0B0C");
  win.contentView.addChildView(osView);
  osView.webContents.loadURL(`${osOrigin()}/admin`);

  // Stay inside Cubic OS; anything else (client portals, WhatsApp, mail links) opens in the normal browser.
  osView.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  osView.webContents.on("will-navigate", (event, url) => {
    if (!isOsUrl(url)) {
      event.preventDefault();
      if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url);
    }
  });
  osView.webContents.on("before-input-event", (_event, input) => {
    if (input.type !== "keyDown") return;
    if (input.alt && input.key === "ArrowLeft" && osView.webContents.navigationHistory.canGoBack()) osView.webContents.navigationHistory.goBack();
    if (input.alt && input.key === "ArrowRight" && osView.webContents.navigationHistory.canGoForward()) osView.webContents.navigationHistory.goForward();
    if (input.key === "F5") osView.webContents.reload();
  });
  osView.webContents.on("did-fail-load", (_e, code, description, url) => {
    if (code === -3) return; // aborted by a redirect
    send("desk:os-offline", { description, url });
  });

  win.on("resize", layout);
  win.once("ready-to-show", () => {
    layout();
    win.show();
  });
  // Closing hides to the tray; Quit from the tray menu really exits.
  win.on("close", (event) => {
    if (!quitting) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on("focus", () => markSeen());
}

function showWindow(panel) {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  if (panel) setPanel(panel);
}

function setPanel(panel) {
  activePanel = panel;
  layout();
  send("desk:panel", panel);
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

/** Opens a Cubic OS page (an /admin path from the API or our own code) in the OS panel. */
function openOs(href) {
  showWindow("os");
  if (typeof href === "string" && href.startsWith("/admin")) osView.webContents.loadURL(osOrigin() + href);
}

/** A Windows notification; clicking it opens `href` in Cubic OS, or just the window. */
function notify(title, body, href) {
  if (!Notification.isSupported()) return;
  const note = new Notification({ title, body: body || "Cubic OS", icon: path.join(RENDERER, "icon.png") });
  note.on("click", () => (href ? openOs(href) : showWindow()));
  note.show();
}

function openQuickAdd() {
  if (quickWin && !quickWin.isDestroyed()) {
    quickWin.show();
    quickWin.focus();
    return;
  }
  quickWin = new BrowserWindow({
    width: 460,
    height: 690,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    title: "Quick add",
    backgroundColor: "#0B0B0C",
    icon: path.join(RENDERER, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  quickWin.loadFile(path.join(RENDERER, "quick.html"));
}

// ---------------------------------------------------------------- tray and notifications

/** "Due this week": compliance, renewal and SLA items from the latest feed, each opening its record. */
function dueMenu() {
  const due = dueItems(latestActivity);
  if (!due.length) return { label: "Due this week: nothing", enabled: false };
  const shown = due.slice(0, 12).map((item) => ({ label: item.title.slice(0, 80), click: () => openOs(item.href) }));
  const more = due.length > shown.length ? [{ type: "separator" }, { label: `${due.length - shown.length} more in Cubic OS…`, click: () => showWindow("os") }] : [];
  return { label: `Due this week (${due.length})`, submenu: [...shown, ...more] };
}

function trayMenu() {
  const count = unreadCount(latestActivity, settings.get().lastSeenActivity);
  return Menu.buildFromTemplate([
    { label: count ? `Open Cubic Desk (${count} new)` : "Open Cubic Desk", click: () => showWindow("os") },
    { label: "Quick add lead, task, time or ticket…", accelerator: "CommandOrControl+Shift+L", click: openQuickAdd },
    dueMenu(),
    { type: "separator" },
    { label: "Websites", click: () => showWindow("sites") },
    { label: "Back up Cubic OS now", click: () => runBackup(true) },
    { type: "separator" },
    {
      label: "Start with Windows",
      type: "checkbox",
      checked: settings.get().startAtLogin,
      click: (item) => {
        settings.update({ startAtLogin: item.checked });
        applyLoginItem();
      },
    },
    { type: "separator" },
    {
      label: "Quit",
      click: () => {
        quitting = true;
        app.quit();
      },
    },
  ]);
}

function refreshTray() {
  if (!tray) return;
  const count = unreadCount(latestActivity, settings.get().lastSeenActivity);
  tray.setToolTip(count ? `Cubic Desk: ${count} new` : "Cubic Desk");
  tray.setContextMenu(trayMenu());
  if (win && process.platform === "win32") {
    win.setOverlayIcon(count ? nativeImage.createFromPath(path.join(RENDERER, "badge.png")) : null, count ? `${count} new` : "");
  }
  send("desk:activity", { items: latestActivity, unread: count });
}

function markSeen() {
  if (!latestActivity.length) return;
  settings.update({ lastSeenActivity: new Date().toISOString() });
  refreshTray();
}

async function poll() {
  try {
    const feed = await osApi("GET", "/api/os/activity");
    latestActivity = Array.isArray(feed.items) ? feed.items : [];
    const fresh = freshItems(latestActivity, announced, primed);
    primed = true;
    fresh.slice(0, 5).forEach((item) => notify(item.title, item.detail, item.href));
    if (fresh.length > 5) notify(`${fresh.length - 5} more updates`, "Open Cubic Desk to see everything.");
    features.onPoll();
    send("desk:poll", { ok: true, at: new Date().toISOString() });
  } catch (error) {
    send("desk:poll", { ok: false, at: new Date().toISOString(), error: error.message });
  }
  refreshTray();
}

function startPolling() {
  clearInterval(pollTimer);
  poll();
  pollTimer = setInterval(poll, settings.get().pollSeconds * 1000);
}

// ---------------------------------------------------------------- backups

/** The text to write: plain JSON, or an encrypted envelope when encryption is on. */
async function backupContent(data) {
  const json = JSON.stringify(data, null, 2);
  if (!settings.get().backupEncrypt) return { content: json, encrypted: false };
  const passphrase = passphrases.get();
  // Never fall back to plain JSON silently once the owner asked for encryption.
  if (!passphrase) throw new Error("Backup encryption is on but the passphrase could not be read. Set it again in Settings.");
  return { content: await encryptText(json, passphrase), encrypted: true };
}

/** Tells Cubic OS when the last backup ran, for the dashboard's backup age. Best effort. */
async function reportBackup(at) {
  try {
    await osApi("POST", "/api/os/health/backup", { at });
  } catch {
    /* older server or a role without settings access: the local backup still counts */
  }
}

async function runBackup(manual) {
  const s = settings.get();
  try {
    const data = await osApi("GET", "/api/os/export");
    const { content, encrypted } = await backupContent(data);
    const file = writeBackup(s.backupDir, content, s.backupKeep, encrypted);
    const at = new Date().toISOString();
    settings.update({ lastBackupAt: at });
    reportBackup(at);
    if (manual && Notification.isSupported()) new Notification({ title: "Backup saved", body: path.basename(file) }).show();
    send("desk:backup", { ok: true, file });
    return { ok: true, file, counts: summarize(data) };
  } catch (error) {
    if (manual && Notification.isSupported()) new Notification({ title: "Backup failed", body: error.message }).show();
    send("desk:backup", { ok: false, error: error.message });
    return { ok: false, error: error.message };
  }
}

function scheduleBackups() {
  // Check every 30 minutes; a backup runs once per day, the first time the app is signed in.
  const tick = () => backupDue(settings.get().lastBackupAt) && runBackup(false);
  setTimeout(tick, 20_000);
  setInterval(tick, 30 * 60_000);
}

function applyLoginItem() {
  app.setLoginItemSettings({ openAtLogin: settings.get().startAtLogin, args: ["--hidden"] });
}

// ---------------------------------------------------------------- IPC

const siteById = (id) => settings.get().sites.find((s) => s.id === id);
const fromTrusted = (event) => {
  // Only our own local pages may call the desk API; the Cubic OS view has no preload at all.
  const url = event.senderFrame && event.senderFrame.url;
  return typeof url === "string" && url.startsWith("file://");
};
const handle = (channel, fn) =>
  ipcMain.handle(channel, async (event, ...args) => {
    if (!fromTrusted(event)) throw new Error("Not allowed");
    return fn(...args);
  });

function registerIpc() {
  handle("desk:state", () => ({
    version: app.getVersion(),
    settings: settings.get(),
    panel: activePanel,
    activity: latestActivity,
    unread: unreadCount(latestActivity, settings.get().lastSeenActivity),
    running: [...running],
    passphraseSaved: passphrases.has(),
    encryptionAvailable: passphrases.available(),
  }));
  handle("desk:panel", (panel) => {
    if (["os", "sites", "content", "backups", "settings", "help"].includes(panel)) setPanel(panel);
    return activePanel;
  });
  handle("desk:os-go", (href) => {
    if (typeof href === "string" && href.startsWith("/admin")) {
      osView.webContents.loadURL(osOrigin() + href);
      setPanel("os");
    }
  });
  handle("desk:os-reload", () => osView.webContents.reload());
  handle("desk:mark-seen", () => markSeen());
  handle("desk:site-status", async (id) => {
    const site = siteById(id);
    return site ? siteStatus(site) : null;
  });
  handle("desk:site-run", async (id, action) => {
    const site = siteById(id);
    if (!site) throw new Error("Unknown site");
    const steps = action === "deploy" ? site.deploy : GIT_ACTIONS[action];
    if (!steps) throw new Error("Unknown action");
    const key = `${id}:${action}`;
    if (running.has(id)) throw new Error("Something is already running for this site. Wait for it to finish.");
    if (action === "deploy") {
      const { response } = await dialog.showMessageBox(win, {
        type: "question",
        buttons: ["Deploy now", "Cancel"],
        defaultId: 1,
        cancelId: 1,
        title: "Deploy to the live website?",
        message: `Deploy ${site.name} to ${site.url}?`,
        detail: `This runs:\n${steps.join("\n")}\n\nin ${site.repo}. Visitors see the new version as soon as it finishes.`,
      });
      if (response !== 0) return { cancelled: true };
    }
    running.add(id);
    send("desk:running", [...running]);
    send("desk:log", { id, line: `\n=== ${action.toUpperCase()} ${site.name} · ${new Date().toLocaleString("en-IN")} ===\n` });
    const code = await runSteps(site.repo, steps, (line) => send("desk:log", { id, line }));
    running.delete(id);
    send("desk:running", [...running]);
    send("desk:log", { id, line: code === 0 ? `\n✔ ${action} finished.\n` : `\n✖ ${action} failed (code ${code}).\n` });
    if (Notification.isSupported()) new Notification({ title: code === 0 ? `${site.name}: ${action} done` : `${site.name}: ${action} failed`, body: code === 0 ? "All steps finished." : "Open Websites to read the log." }).show();
    return { code, key };
  });
  handle("desk:site-open", async (id, what, file) => {
    const site = siteById(id);
    if (!site) throw new Error("Unknown site");
    if (what === "live") return shell.openExternal(site.url);
    if (!isRepo(site.repo)) throw new Error(`Repo folder not found: ${site.repo}`);
    if (what === "folder") return shell.openPath(site.repo);
    if (what === "code") {
      const { spawn } = require("node:child_process");
      spawn("code", [site.repo], { shell: true, detached: true, windowsHide: true }).unref();
      return true;
    }
    if (what === "file") {
      const allowed = (site.contentFiles || []).includes(file);
      if (!allowed) throw new Error("Not an editable content file");
      const full = path.join(site.repo, file);
      if (!fs.existsSync(full)) throw new Error(`File not found: ${file}`);
      return shell.openPath(full);
    }
    throw new Error("Unknown target");
  });
  handle("desk:backup-now", () => runBackup(true));
  handle("desk:backup-list", () => listBackups(settings.get().backupDir));
  handle("desk:backup-summary", (name) => {
    const dir = settings.get().backupDir;
    const safe = path.basename(String(name));
    const full = path.join(dir, safe);
    if (!fs.existsSync(full)) throw new Error("Backup not found");
    return summarizeBackup(fs.readFileSync(full, "utf8"), passphrases.get());
  });
  handle("desk:backup-passphrase", (passphrase) => {
    // An empty value forgets the passphrase and turns encryption off; old .enc files then need it typed again.
    if (passphrase === "" || passphrase === null) {
      passphrases.clear();
      return settings.update({ backupEncrypt: false });
    }
    passphrases.set(String(passphrase));
    return settings.update({ backupEncrypt: true });
  });
  handle("desk:backup-folder", () => {
    fs.mkdirSync(settings.get().backupDir, { recursive: true });
    return shell.openPath(settings.get().backupDir);
  });
  handle("desk:settings-save", (patch) => {
    const before = settings.get();
    if (patch && patch.backupEncrypt === true && !passphrases.has()) throw new Error("Set a backup passphrase before turning encryption on.");
    const next = settings.update(patch || {});
    applyLoginItem();
    if (next.pollSeconds !== before.pollSeconds) startPolling();
    if (next.osUrl !== before.osUrl) osView.webContents.loadURL(`${next.osUrl}/admin`);
    return next;
  });
  handle("desk:pick-folder", async () => {
    const result = await dialog.showOpenDialog(win, { properties: ["openDirectory"] });
    return result.canceled ? null : result.filePaths[0];
  });
  handle("desk:quick-add", async (input) => {
    const { path: apiPath, body } = buildQuickAdd(input, localDate());
    const saved = await osApi("POST", apiPath, body);
    if (input.kind === "lead" || input.kind === "ticket") poll();
    return { ok: true, id: saved && saved.id };
  });
  handle("desk:quick-options", () => features.getOptions());
  handle("desk:client-sites", () => features.siteState());
  handle("desk:client-sites-check", () => features.checkSites());
  handle("desk:quick-open", () => openQuickAdd());
  handle("desk:quick-close", () => quickWin && !quickWin.isDestroyed() && quickWin.close());
  handle("desk:open-external", (url) => {
    if (typeof url === "string" && /^https:\/\//.test(url)) shell.openExternal(url);
  });
}

// ---------------------------------------------------------------- app lifecycle

app.whenReady().then(() => {
  app.setAppUserModelId("com.cubictech.desk");
  settings = new Settings(app.getPath("userData"), app.getPath("home"));
  passphrases = new PassphraseStore(app.getPath("userData"), safeStorage);
  features = createFeatures({ osApi, settings, notify, send });
  registerIpc();
  createWindow();
  if (process.argv.includes("--hidden")) win.once("ready-to-show", () => win.hide());

  tray = new Tray(nativeImage.createFromPath(path.join(RENDERER, "tray.png")));
  tray.on("click", () => showWindow());
  refreshTray();

  globalShortcut.register("CommandOrControl+Shift+L", openQuickAdd);
  applyLoginItem();
  startPolling();
  scheduleBackups();
  features.start();

  // Polling pauses while the laptop sleeps; catch up on wake (feed, Monday nudge, site checks).
  require("electron").powerMonitor.on("resume", () => {
    poll();
    features.tick();
  });
  // After the user signs in inside the Cubic OS tab, poll straight away.
  osView.webContents.on("did-navigate-in-page", () => !primed && poll());
});

app.on("before-quit", () => {
  quitting = true;
});
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => {
  /* stay in the tray */
});
