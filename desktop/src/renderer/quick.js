"use strict";
/* global desk */
const forms = { lead: document.getElementById("lead"), task: document.getElementById("task") };

document.querySelectorAll("[data-kind]").forEach((tab) =>
  tab.addEventListener("click", () => {
    Object.entries(forms).forEach(([kind, form]) => (form.hidden = kind !== tab.dataset.kind));
    document.querySelectorAll("[data-kind]").forEach((t) => (t.className = `btn ${t === tab ? "primary" : "ghost"}`));
    forms[tab.dataset.kind].querySelector("input").focus();
  }),
);

Object.entries(forms).forEach(([kind, form]) =>
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const msg = form.querySelector(".msg");
    const button = form.querySelector("button");
    button.disabled = true;
    msg.textContent = "Saving…";
    try {
      await desk.quickAdd({ kind, ...Object.fromEntries(new FormData(form)) });
      msg.textContent = "Saved to Cubic OS.";
      form.reset();
      setTimeout(() => desk.quickClose(), 700);
    } catch (error) {
      msg.textContent = (error.message || String(error)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
    } finally {
      button.disabled = false;
    }
  }),
);

document.addEventListener("keydown", (event) => event.key === "Escape" && desk.quickClose());
