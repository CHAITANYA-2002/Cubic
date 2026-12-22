"use strict";
/* global desk */
const forms = Object.fromEntries(["lead", "task", "time", "ticket"].map((kind) => [kind, document.getElementById(kind)]));

/** Fills the project and account pickers from Cubic OS (cached by the main process). */
async function loadOptions() {
  let options = { projects: [], clients: [] };
  try {
    options = await desk.quickOptions();
  } catch {
    /* not signed in yet: the pickers say so */
  }
  document.querySelectorAll("select[data-options]").forEach((select) => {
    const list = options[select.dataset.options] || [];
    const keep = select.value;
    const label = (item) => (item.status ? `${item.name} (${item.status})` : item.name);
    const empty = select.dataset.options === "projects" ? "No projects yet. Sign in to Cubic OS first." : "No accounts yet. Sign in to Cubic OS first.";
    select.replaceChildren(
      ...(list.length ? [new Option("Choose…", "")] : [new Option(empty, "")]),
      ...list.map((item) => new Option(label(item), String(item.id))),
    );
    if (keep && list.some((item) => String(item.id) === keep)) select.value = keep;
  });
}

document.querySelectorAll("[data-kind]").forEach((tab) =>
  tab.addEventListener("click", () => {
    Object.entries(forms).forEach(([kind, form]) => (form.hidden = kind !== tab.dataset.kind));
    document.querySelectorAll("[data-kind]").forEach((t) => (t.className = `btn ${t === tab ? "primary" : "ghost"}`));
    forms[tab.dataset.kind].querySelector("input, select").focus();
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
loadOptions();
window.addEventListener("focus", loadOptions);
