import { useEffect, useMemo, useState, type FormEvent } from "react";
import bundledCrops from "./data/crops.json";
import { I18nProvider, useI18n } from "./i18n";
import type { Crop } from "./types";

/* ---------- Navbar: mobile hamburger + language picker ---------- */
function Navbar() {
  const { t, lang, setLang, langs } = useI18n();
  const [open, setOpen] = useState(false);
  const link = "block px-2 py-3 text-white hover:underline md:py-1";
  return (
    <header className="sticky top-0 z-10 bg-leaf px-4 py-2 md:flex md:items-center md:justify-between">
      <div className="flex items-center justify-between">
        <a href="#top" className="text-lg font-bold text-white">🌾 AgriConnect AI</a>
        <button className="min-h-[44px] min-w-[44px] rounded-lg border border-white/50 text-2xl text-white md:hidden"
          aria-controls="menu" aria-expanded={open} aria-label="Toggle menu" onClick={() => setOpen(!open)}>☰</button>
      </div>
      <nav id="menu" aria-label="Main" className={`${open ? "flex" : "hidden"} flex-col gap-2 md:flex md:flex-row md:items-center md:gap-4`}>
        <a className={link} href="#features" onClick={() => setOpen(false)}>{t("features")}</a>
        <a className={link} href="#crops" onClick={() => setOpen(false)}>{t("crops")}</a>
        <a className={link} href="#contact" onClick={() => setOpen(false)}>{t("contact")}</a>
        <a className="rounded-lg bg-sun px-4 py-2 font-bold text-neutral-900" href="/app/">{t("cta")}</a>
        <label className="sr-only" htmlFor="lang">Language</label>
        <select id="lang" value={lang} onChange={(e) => setLang(e.target.value)}
          className="min-h-[44px] rounded-lg border bg-white px-2 text-neutral-900">
          {Object.entries(langs).map(([code, l]) => <option key={code} value={code}>{l.label}</option>)}
        </select>
      </nav>
    </header>
  );
}

/* ---------- Hero ---------- */
function Hero() {
  const { t, langs, lang } = useI18n();
  return (
    <section id="top" className="px-4 py-14 text-center">
      <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-tight text-leaf dark:text-green-300 md:text-5xl">{t("title")}</h1>
      <p className="mt-3 text-lg">{t("sub")}</p>
      <a href="/app/" className="mt-6 inline-block min-h-[44px] rounded-lg bg-sun px-6 py-3 font-bold text-neutral-900">{t("cta")}</a>
      {langs[lang]?.draft && <p className="mt-3 text-sm opacity-70">Draft translation – help us improve it.</p>}
    </section>
  );
}

/* ---------- Features (CSS grid via Tailwind) ---------- */
function Features() {
  const { t } = useI18n();
  const items: [string, "f1" | "f2" | "f3"][] = [["📈", "f1"], ["🔒", "f2"], ["🛡️", "f3"]];
  return (
    <section id="features" className="mx-auto max-w-5xl px-4 py-8" aria-labelledby="fh">
      <h2 id="fh" className="mb-4 text-2xl font-bold text-leaf dark:text-green-300">{t("features")}</h2>
      <ul className="grid gap-3 sm:grid-cols-3">
        {items.map(([icon, k]) => (
          <li key={k} className="rounded-2xl border border-green-200 bg-white p-4 dark:border-green-900 dark:bg-[#182218]">
            <span className="text-3xl" aria-hidden="true">{icon}</span><h3 className="mt-1 text-lg font-semibold">{t(k)}</h3>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Crops: from /api/crops, falls back to bundled JSON ---------- */
function Crops() {
  const { t } = useI18n();
  const [crops, setCrops] = useState<Crop[]>(bundledCrops as Crop[]);
  const [q, setQ] = useState(""); const [cat, setCat] = useState("");
  useEffect(() => { fetch("/api/crops").then((r) => (r.ok ? r.json() : Promise.reject())).then(setCrops).catch(() => {}); }, []);
  const cats = useMemo(() => [...new Set(crops.map((c) => c.category))].sort(), [crops]);
  const shown = crops.filter((c) => (!cat || c.category === cat) && c.name.toLowerCase().includes(q.trim().toLowerCase()));
  const field = "min-h-[44px] w-full rounded-lg border border-green-200 bg-white px-3 text-neutral-900";
  return (
    <section id="crops" className="mx-auto max-w-5xl px-4 py-8" aria-labelledby="ch">
      <h2 id="ch" className="mb-4 text-2xl font-bold text-leaf dark:text-green-300">{t("crops")}</h2>
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
        <label className="sr-only" htmlFor="cq">Search crops</label>
        <input id="cq" type="search" className={field} placeholder="Search crops…" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="sr-only" htmlFor="cc">Category</label>
        <select id="cc" className={field} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All</option>{cats.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <p role="status" aria-live="polite" className="mt-2 text-sm">{shown.length} / {crops.length}</p>
      <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c) => (
          <li key={c.slug} className="rounded-2xl border border-green-200 bg-white p-4 dark:border-green-900 dark:bg-[#182218]">
            <h3 className="font-semibold">{c.name}</h3>
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-leaf">{c.category}</span>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
              <dt className="opacity-70">Season</dt><dd>{c.season}</dd>
              <dt className="opacity-70">Duration</dt><dd>{c.days}{/\d/.test(c.days) ? " days" : ""}</dd>
              <dt className="opacity-70">Soil</dt><dd>{c.soil}</dd>
              <dt className="opacity-70">Water</dt><dd>{c.water}</dd>
              <dt className="opacity-70">Sample price</dt><dd>Rs {c.modal}/kg</dd>
            </dl>
            <p className="mt-2 text-sm">{c.note}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs opacity-70">Prices are SAMPLE values for the demo, not live mandi rates. Growing details are indicative – confirm locally.</p>
    </section>
  );
}

/* ---------- Contact form (typed, validated, aria-live status) ---------- */
function Contact() {
  const { t, lang } = useI18n();
  const [status, setStatus] = useState<{ msg: string; err: boolean }>({ msg: "", err: false });
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (!d.name?.trim() || !form.email.checkValidity() || (d.message ?? "").trim().length < 5)
      return setStatus({ msg: "Please fill in your name, a valid email and a message.", err: true });
    setStatus({ msg: "Sending…", err: false });
    try {
      const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...d, lang }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setStatus({ msg: j.error || "Could not send. Please try again.", err: true });
      form.reset(); setStatus({ msg: "Thank you! We will reply soon.", err: false });
    } catch { setStatus({ msg: "Cannot reach the server. Start the backend and try again.", err: true }); }
  }
  const field = "min-h-[44px] w-full rounded-lg border border-green-200 bg-white px-3 py-2 text-neutral-900";
  return (
    <section id="contact" className="mx-auto max-w-xl px-4 py-8" aria-labelledby="kh">
      <h2 id="kh" className="mb-4 text-2xl font-bold text-leaf dark:text-green-300">{t("contact")}</h2>
      <form onSubmit={onSubmit} noValidate className="grid gap-2">
        <label htmlFor="cn" className="text-sm">{t("name")}</label>
        <input id="cn" name="name" autoComplete="name" required className={field} />
        <label htmlFor="ce" className="text-sm">Email</label>
        <input id="ce" name="email" type="email" autoComplete="email" required className={field} />
        <label htmlFor="cm" className="text-sm">{t("msg")}</label>
        <textarea id="cm" name="message" rows={4} required minLength={5} className={field} />
        {/* Honeypot: invisible to people, bots fill it */}
        <div className="absolute -left-[9999px]" aria-hidden="true"><label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <button className="mt-2 min-h-[44px] rounded-lg bg-sun px-6 py-3 font-bold text-neutral-900">{t("send")}</button>
        <p role="status" aria-live="polite" className={status.err ? "text-red-700" : "text-leaf dark:text-green-300"}>{status.msg}</p>
      </form>
    </section>
  );
}

/* ---------- Footer ---------- */
function Footer() {
  const { t } = useI18n();
  return (
    <footer className="mt-6 bg-leaf px-4 py-5 text-center text-white">
      <p>© {new Date().getFullYear()} AgriConnect AI · AgriShield AI</p>
      <p><a className="underline" href="/app/">Marketplace</a> · <a className="underline" href="#features">{t("features")}</a> · <a className="underline" href="#contact">{t("contact")}</a></p>
    </footer>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:bg-white focus:p-2">Skip to content</a>
      <Navbar />
      <main id="main"><Hero /><Features /><Crops /><Contact /></main>
      <Footer />
    </I18nProvider>
  );
}
