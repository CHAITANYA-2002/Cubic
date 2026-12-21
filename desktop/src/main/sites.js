"use strict";
const fs = require("node:fs");
const path = require("node:path");
const tls = require("node:tls");
const { spawn, execFile } = require("node:child_process");

/** HTTP status and time for one page. Never throws. */
async function checkPage(url) {
  const started = Date.now();
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "user-agent": "CubicDesk/1.0 status-check" } });
    return { url, status: res.status, ok: res.ok, ms: Date.now() - started };
  } catch (error) {
    return { url, status: 0, ok: false, ms: Date.now() - started, error: String(error && error.message ? error.message : error) };
  }
}

/** Days until the site's TLS certificate expires, or null if it could not be read. */
function sslDaysLeft(hostname) {
  return new Promise((resolve) => {
    const socket = tls.connect({ host: hostname, port: 443, servername: hostname, timeout: 10000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      if (!cert || !cert.valid_to) return resolve(null);
      resolve(Math.floor((Date.parse(cert.valid_to) - Date.now()) / 86_400_000));
    });
    socket.on("error", () => resolve(null));
    socket.on("timeout", () => (socket.destroy(), resolve(null)));
  });
}

function isRepo(repo) {
  return typeof repo === "string" && path.isAbsolute(repo) && fs.existsSync(path.join(repo, ".git"));
}

function git(repo, args) {
  return new Promise((resolve) => {
    execFile("git", args, { cwd: repo, windowsHide: true, timeout: 20000 }, (error, stdout) => resolve(error ? "" : String(stdout).trim()));
  });
}

/** Branch, changed files and commits not yet pushed. */
async function gitStatus(repo) {
  if (!isRepo(repo)) return { available: false };
  const [branch, porcelain, ahead, behind, last] = await Promise.all([
    git(repo, ["rev-parse", "--abbrev-ref", "HEAD"]),
    git(repo, ["status", "--porcelain"]),
    git(repo, ["rev-list", "--count", "@{u}..HEAD"]),
    git(repo, ["rev-list", "--count", "HEAD..@{u}"]),
    git(repo, ["log", "-1", "--format=%h %s (%cr)"]),
  ]);
  const changed = porcelain ? porcelain.split(/\r?\n/).filter(Boolean) : [];
  return {
    available: true,
    branch,
    changed: changed.length,
    changedFiles: changed.slice(0, 15).map((line) => line.slice(3)),
    ahead: Number(ahead) || 0,
    behind: Number(behind) || 0,
    lastCommit: last,
  };
}

async function siteStatus(site) {
  const host = new URL(site.url).hostname;
  const [pages, sslDays, repo] = await Promise.all([Promise.all(site.pages.map((p) => checkPage(site.url + p))), sslDaysLeft(host), gitStatus(site.repo)]);
  return { id: site.id, checkedAt: new Date().toISOString(), pages, sslDays, repo, up: pages.every((p) => p.ok) };
}

/**
 * Runs a fixed list of shell commands in the site's repo, one after another, streaming output.
 * The commands come from code (settings.js), never from the renderer.
 */
function runSteps(repo, steps, onLine) {
  return new Promise((resolve) => {
    if (!isRepo(repo)) {
      onLine(`Repo folder not found: ${repo}\n`);
      return resolve(1);
    }
    let index = 0;
    const next = () => {
      if (index >= steps.length) return resolve(0);
      const command = steps[index++];
      onLine(`\n$ ${command}\n`);
      const child = spawn(command, { cwd: repo, shell: true, windowsHide: true, env: { ...process.env, FORCE_COLOR: "0", CI: "1" } });
      child.stdout.on("data", (d) => onLine(String(d)));
      child.stderr.on("data", (d) => onLine(String(d)));
      child.on("error", (error) => (onLine(`${error.message}\n`), resolve(1)));
      child.on("close", (code) => {
        if (code !== 0) {
          onLine(`\nStopped: "${command}" exited with code ${code}.\n`);
          return resolve(code || 1);
        }
        next();
      });
    };
    next();
  });
}

const GIT_ACTIONS = {
  pull: ["git pull --ff-only"],
  push: ["git push"],
};

module.exports = { checkPage, sslDaysLeft, gitStatus, siteStatus, runSteps, isRepo, GIT_ACTIONS };
