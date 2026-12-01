/* AgriConnect landing page – vanilla JS, no frameworks.
   Loads translations + crops from the backend (/api/*) and falls back to the bundled JSON files so the page also works offline. */
"use strict";
const $ = (s) => document.querySelector(s);
let I18N = {}, CROPS = [], lang = localStorage.getItem("lang") || "en";

/** Fetch JSON from the API first, then from a local file. */
async function getJSON(api, file) {
  for (const url of [api, file]) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { /* try next source */ }
  }
  return null;
}
/** Translate a key; per-key fallback to English so a missing string never shows blank. */
const t = (k) => (I18N[lang] && I18N[lang].t[k]) || (I18N.en && I18N.en.t[k]) || k;

/** Apply the chosen language to every [data-i18n] element, set text direction (RTL for Urdu/Kashmiri/Sindhi). */
function applyLang() {
  const L = I18N[lang] || I18N.en;
  document.documentElement.lang = lang;
  document.documentElement.dir = L && L.rtl ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $("#draftNote").hidden = !(L && L.draft);
  localStorage.setItem("lang", lang);
}

/** Crop cards – text is inserted with textContent/DOM APIs only (no innerHTML) to avoid XSS. */
function renderCrops() {
  const q = $("#cropQ").value.trim().toLowerCase(), cat = $("#cropCat").value;
  const list = CROPS.filter((c) => (!cat || c.category === cat) && (!q || c.name.toLowerCase().includes(q)));
  $("#cropCount").textContent = list.length + " / " + CROPS.length;
  const ul = $("#cropList"); ul.replaceChildren();
  for (const c of list) {
    const li = document.createElement("li"); li.className = "card";
    const h = document.createElement("h3"); h.textContent = c.name;
    const b = document.createElement("span"); b.className = "badge"; b.textContent = c.category;
    const dl = document.createElement("dl");
    [["Season", c.season], ["Duration", c.days + (/\d/.test(c.days) ? " days" : "")], ["Soil", c.soil], ["Water", c.water], ["Sample price", "Rs " + c.modal + "/kg"]]
      .forEach(([k, v]) => { const dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = v; dl.append(dt, dd); });
    const p = document.createElement("p"); p.textContent = c.note;
    li.append(h, b, dl, p); ul.append(li);
  }
}

/** Mobile menu toggle with aria-expanded kept in sync. */
function initMenu() {
  const btn = $("#menuBtn"), menu = $("#menu");
  btn.addEventListener("click", () => { const o = menu.classList.toggle("open"); btn.setAttribute("aria-expanded", o); });
  menu.addEventListener("click", (e) => { if (e.target.tagName === "A") { menu.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { menu.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); btn.focus(); } });
}

/** Contact form: client-side validation, then POST /api/contact. Status is announced via aria-live. */
function initForm() {
  const f = $("#contactForm"), s = $("#formStatus");
  const say = (m, cls) => { s.textContent = m; s.className = cls; };
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)); d.lang = lang;
    if (!d.name.trim() || !f.email.checkValidity() || d.message.trim().length < 5) return say("Please fill in your name, a valid email and a message.", "err");
    say("Sending…", "");
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return say(j.error || "Could not send. Please try again.", "err");
      f.reset(); say("Thank you! We will reply soon.", "ok");
    } catch (err) { say("Cannot reach the server. Start the backend (python app.py) and try again.", "err"); }
  });
}

async function init() {
  $("#yr").textContent = new Date().getFullYear();
  I18N = (await getJSON("/api/i18n", "i18n.json")) || {};
  CROPS = (await getJSON("/api/crops", "crops.json")) || [];
  if (!I18N[lang]) lang = "en";
  const sel = $("#lang");
  sel.replaceChildren(...Object.entries(I18N).map(([code, v]) => { const o = new Option(v.label, code, false, code === lang); return o; }));
  sel.addEventListener("change", () => { lang = sel.value; applyLang(); });
  const cats = [...new Set(CROPS.map((c) => c.category))].sort();
  $("#cropCat").append(...cats.map((c) => new Option(c, c)));
  $("#cropQ").addEventListener("input", renderCrops); $("#cropCat").addEventListener("change", renderCrops);
  applyLang(); renderCrops(); initMenu(); initForm();
}
init();
