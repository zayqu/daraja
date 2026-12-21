"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ads from "@/components/admin/ads.module.css";
import useDialog from "@/components/ui/useDialog";
import styles from "@/components/dashboard/dashboard.module.css";

async function send(body) {
  try {
    const response = await fetch("/api/admin/ads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    return { ok: response.ok, payload };
  } catch {
    return { ok: false, payload: { error: "Network problem. Please try again." } };
  }
}

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(body, { refresh = true } = {}) {
    setBusy(true);
    setError("");
    const result = await send(body);
    setBusy(false);
    if (!result.ok) setError(result.payload.error || "Not saved");
    else if (refresh) router.refresh();
    return result;
  }
  return { busy, error, setError, run };
}

// The global switch for every ad on the site, in plain words.
export function AdsMasterSwitch({ enabled, liveCount, total }) {
  const [dialog, ask] = useDialog();
  const { busy, error, run } = useAction();
  async function toggle() {
    const next = !enabled;
    const message = next
      ? `${liveCount} ad(s) switched on will start showing to visitors within a minute.`
      : "All ads stop showing within a minute. Your ads are kept.";
    if (!(await ask({ title: next ? "Start showing ads?" : "Stop all ads?", message, confirmLabel: next ? "Start" : "Stop", tone: next ? undefined : "danger" })).confirmed) return;
    await run({ action: "master", enabled: next });
  }
  let sentence;
  if (!total) sentence = "No ads yet. Add your first ad below.";
  else if (enabled) sentence = liveCount ? `${liveCount} ad(s) showing to visitors.` : "Ads are on, but every ad below is switched off.";
  else sentence = liveCount ? `${liveCount} ad(s) ready. Turn on to start showing them.` : "Switch on the ads you want below, then turn this on.";
  return (
    <div className={ads.hero}>
      <div className={ads.heroText}>
        <strong><span className={`${ads.statusDot} ${enabled ? ads.statusDotOn : ""}`} aria-hidden="true" />Ads on Daraja: {enabled ? "On" : "Off"}</strong>
        <p>{sentence} Ads never show on sign-in, account, CV, employer or apply pages.</p>
      </div>
      <div className={styles.settingControl}>
        <button type="button" role="switch" aria-checked={enabled} aria-label="Ads on Daraja" className={`${styles.toggle} ${enabled ? styles.toggleOn : ""}`} disabled={busy} onClick={toggle} />
        {error ? <span className={styles.errorText} role="alert">{error}</span> : null}
      </div>
      {dialog}
    </div>
  );
}

// One saved ad: name, what it is, where it shows, on/off.
export function AdCard({ unit, description, where, siteOn }) {
  const [dialog, ask] = useDialog();
  const { busy, error, run } = useAction();
  async function remove() {
    if (!(await ask({ title: `Remove "${unit.name}"?`, message: "It stops showing within a minute. To bring it back, add its code again.", confirmLabel: "Remove", tone: "danger" })).confirmed) return;
    await run({ action: "delete", id: unit.id });
  }
  const status = unit.enabled ? (siteOn ? "Showing" : "Ready (ads are off at the top)") : "Switched off";
  return (
    <article className={ads.adCard}>
      <h3>{unit.name}</h3>
      <p className={ads.adMeta}>{description}</p>
      <p className={ads.adMeta}>Where: {where}</p>
      <div className={ads.adFoot}>
        <span className={ads.adMeta}><span className={`${ads.statusDot} ${unit.enabled && siteOn ? ads.statusDotOn : ""}`} aria-hidden="true" />{status}</span>
        <button type="button" role="switch" aria-checked={unit.enabled} aria-label={`Show ${unit.name}`} className={`${styles.toggle} ${unit.enabled ? styles.toggleOn : ""}`} disabled={busy} onClick={() => run({ action: "toggle", id: unit.id, enabled: !unit.enabled })} />
      </div>
      <button type="button" className={styles.buttonDanger} disabled={busy} onClick={remove}>Remove</button>
      {error ? <span className={styles.errorText} role="alert">{error}</span> : null}
      {dialog}
    </article>
  );
}

// A small drawing of the page with the ad spot highlighted.
function PlacementDrawing({ placement }) {
  if (placement === "site") {
    return (
      <span className={ads.mock} aria-hidden="true">
        <span className={ads.mockLine} /><span className={ads.mockLine} /><span className={ads.mockLine} />
        <span className={ads.mockFloat} />
      </span>
    );
  }
  const order = { "home-after-jobs": 1, "jobs-list-bottom": 3, "job-page-bottom": 2 }[placement] ?? 2;
  return (
    <span className={ads.mock} aria-hidden="true">
      {[0, 1, 2, 3].map((index) => <span key={index} className={index === order ? ads.mockAd : ads.mockLine} />)}
    </span>
  );
}

const EMPTY_FORM = { name: "", placement: "", pages: "all", extraHosts: "", image: "", link: "", alt: "", advertiser: "", label: "" };

// Add an ad in three steps. Daraja reads the pasted code in the background;
// the administrator only sees plain words.
export function AddAdForm({ formats, placements, networks }) {
  const { busy, error, setError, run } = useAction();
  const [kind, setKind] = useState("");
  const [code, setCode] = useState("");
  const [detected, setDetected] = useState(null);
  const [askSocialBar, setAskSocialBar] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saved, setSaved] = useState("");
  const isImage = kind === "image";
  const isLink = kind === "link";
  const formatKey = isImage ? "direct-image" : isLink ? "sponsored-link" : detected?.format;
  const format = formatKey ? formats[formatKey] : null;
  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  async function check(text, chosenFormat = "") {
    setDetected(null);
    setAskSocialBar(false);
    if (!text.trim()) {
      setError("");
      return;
    }
    const { ok, payload } = await run({ action: "check", code: text, format: chosenFormat }, { refresh: false });
    if (!ok) {
      if ((payload.needsFormat || []).includes("adsterra-social-bar")) {
        setError("");
        setAskSocialBar(true);
      }
      return;
    }
    setError("");
    setDetected(payload);
    setForm((current) => ({ ...current, placement: formats[payload.format].placements[0] }));
  }

  // Read the code shortly after the administrator stops typing or pastes.
  useEffect(() => {
    if (kind !== "code") return undefined;
    const timer = setTimeout(() => check(code), 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, kind]);

  function choose(next) {
    setKind(next);
    setDetected(null);
    setAskSocialBar(false);
    setError("");
    setSaved("");
    const fixed = { image: "direct-image", link: "sponsored-link" }[next];
    setForm({ ...EMPTY_FORM, placement: fixed ? formats[fixed].placements[0] : "" });
  }

  async function save() {
    const name = form.name.trim() || `${isLink ? "Sponsored link" : networks[format.provider]}: ${placements[form.placement].label}`;
    const unit = isLink
      ? { name, format: "sponsored-link", placement: form.placement, params: { link: form.link, label: form.label } }
      : isImage
      ? { name, format: "direct-image", placement: form.placement, params: { image: form.image, link: form.link, alt: form.alt, advertiser: form.advertiser } }
      : { name, format: detected.format, placement: form.placement, pages: form.pages, params: detected.params, extraHosts: form.extraHosts };
    const { ok } = await run({ action: "save", unit });
    if (ok) {
      setSaved("Saved. It is switched off for now: switch it on in Your ads above.");
      setCode("");
      setDetected(null);
      setKind("");
      setForm(EMPTY_FORM);
    }
  }

  return (
    <div className={ads.steps}>
      <section className={ads.step}>
        <h3><span className={ads.stepNumber}>1</span>What are you adding?</h3>
        <div className={ads.choices}>
          <button type="button" className={ads.choice} aria-pressed={kind === "code"} onClick={() => choose("code")}>
            <strong>Code from an ad network</strong>
            <span>Monetag or Adsterra gave you a piece of code.</span>
          </button>
          <button type="button" className={ads.choice} aria-pressed={kind === "link"} onClick={() => choose("link")}>
            <strong>A sponsored link</strong>
            <span>A link from your ad network (for example a Monetag Direct Link), shown as &quot;Sponsored&quot;.</span>
          </button>
          <button type="button" className={ads.choice} aria-pressed={kind === "image"} onClick={() => choose("image")}>
            <strong>My own picture ad</strong>
            <span>A business pays you directly, or a Daraja promotion.</span>
          </button>
        </div>
      </section>

      {kind === "code" ? (
        <section className={ads.step}>
          <h3><span className={ads.stepNumber}>2</span>Paste the code</h3>
          <textarea className={styles.textarea} rows={5} value={code} onChange={(event) => setCode(event.target.value)} spellCheck={false} placeholder="Paste the code from your ad network here" aria-label="Ad code" />
          {busy && !detected ? <p className={styles.help} role="status">Checking…</p> : null}
          {askSocialBar ? (
            <div className={ads.question}>
              <span>Is this an Adsterra <strong>Social Bar</strong>? (The same code is used for Popunders, which Daraja does not allow.)</span>
              <div className={ads.questionActions}>
                <button type="button" className={styles.button} onClick={() => check(code, "adsterra-social-bar")}>Yes, Social Bar</button>
                <button type="button" className={styles.buttonGhost} onClick={() => { setAskSocialBar(false); setError("Popunders are not allowed on Daraja. Choose another ad type in Adsterra."); }}>No</button>
              </div>
            </div>
          ) : null}
          {detected ? (
            <div className={ads.found} role="status">
              <span aria-hidden="true">✓</span>
              <span><strong>{networks[format.provider]} ad found</strong>{format.plain}.</span>
            </div>
          ) : null}
        </section>
      ) : null}

      {isImage ? (
        <section className={ads.step}>
          <h3><span className={ads.stepNumber}>2</span>Your picture ad</h3>
          <div className={styles.formGrid}>
            <label className={styles.field}><span>Link to the picture</span><input className={styles.input} value={form.image} onChange={update("image")} placeholder="https://…/banner.jpg" /><span className={styles.help}>Right-click the picture on the advertiser&apos;s site and copy its address.</span></label>
            <label className={styles.field}><span>Where the ad opens</span><input className={styles.input} value={form.link} onChange={update("link")} placeholder="https://advertiser.co.tz" /></label>
            <label className={styles.field}><span>What the picture shows</span><input className={styles.input} value={form.alt} onChange={update("alt")} placeholder="Student account offer" /><span className={styles.help}>Read aloud for people who cannot see it.</span></label>
            <label className={styles.field}><span>Advertiser (optional)</span><input className={styles.input} value={form.advertiser} onChange={update("advertiser")} /></label>
          </div>
        </section>
      ) : null}

      {isLink ? (
        <section className={ads.step}>
          <h3><span className={ads.stepNumber}>2</span>Your sponsored link</h3>
          <div className={styles.formGrid}>
            <label className={styles.field}><span>Link address</span><input className={styles.input} value={form.link} onChange={update("link")} placeholder="https://…" /></label>
            <label className={styles.field}><span>Words visitors see</span><input className={styles.input} value={form.label} onChange={update("label")} placeholder="See today's offers" /><span className={styles.help}>Shown with a &quot;Sponsored&quot; label and opens in a new tab. It cannot be worded as jobs, so job seekers are never misled.</span></label>
          </div>
        </section>
      ) : null}

      {format ? (
        <section className={ads.step}>
          <h3><span className={ads.stepNumber}>3</span>Where should it show?</h3>
          <div className={ads.choices}>
            {format.placements.map((key) => (
              <button key={key} type="button" className={ads.choice} aria-pressed={form.placement === key} onClick={() => setForm({ ...form, placement: key })}>
                <PlacementDrawing placement={key} />
                <strong>{placements[key].label}</strong>
                <span>{placements[key].help}</span>
              </button>
            ))}
          </div>
          {form.placement === "site" ? (
            <div className={ads.choices} style={{ marginTop: "0.75rem" }}>
              <button type="button" className={ads.choice} aria-pressed={form.pages === "all"} onClick={() => setForm({ ...form, pages: "all" })}><strong>All pages</strong></button>
              <button type="button" className={ads.choice} aria-pressed={form.pages === "jobs"} onClick={() => setForm({ ...form, pages: "jobs" })}><strong>Only job pages</strong></button>
            </div>
          ) : null}
          <label className={styles.field} style={{ marginTop: "0.75rem" }}>
            <span>Name (optional, only you see it)</span>
            <input className={styles.input} value={form.name} onChange={update("name")} placeholder={`${networks[format.provider]}: ${placements[form.placement]?.label || ""}`} />
          </label>
          {detected ? (
            <details className={ads.advanced} style={{ marginTop: "0.75rem" }}>
              <summary>Ad not showing after you switch it on?</summary>
              <label className={styles.field} style={{ marginTop: "0.5rem" }}>
                <span>Extra web addresses from your ad network</span>
                <input className={styles.input} value={form.extraHosts} onChange={update("extraHosts")} placeholder="cdn.network.com" />
                <span className={styles.help}>Only if the network&apos;s help says its ads load from other addresses. Up to five.</span>
              </label>
            </details>
          ) : null}
          <div className={styles.formActions} style={{ marginTop: "0.75rem" }}>
            <button type="button" className={styles.buttonPrimary} disabled={busy || !form.placement} onClick={save}>Save ad</button>
          </div>
        </section>
      ) : null}

      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
      {saved ? <p className={styles.help} role="status">{saved}</p> : null}
    </div>
  );
}

export function VerificationForm({ verification }) {
  const { busy, error, run } = useAction();
  const [values, setValues] = useState(verification);
  const [saved, setSaved] = useState(false);
  return (
    <div className={styles.settingForm}>
      <div className={styles.formGrid}>
        <label className={styles.field}>
          <span>Monetag site code</span>
          <input className={styles.input} value={values.monetag} onChange={(event) => setValues({ ...values, monetag: event.target.value })} />
          <span className={styles.help}>Paste the line Monetag shows under Verification → Insert code. Do not use Monetag&apos;s file (sw.js) method: it installs push notifications, which Daraja does not allow.</span>
        </label>
      </div>
      <div className={styles.formActions}>
        <button type="button" className={styles.button} disabled={busy} onClick={async () => setSaved((await run({ action: "verification", verification: values })).ok)}>Save</button>
      </div>
      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
      {saved ? <p className={styles.help} role="status">Saved.</p> : null}
    </div>
  );
}

export function AdsTxtForm({ lines }) {
  const { busy, error, run } = useAction();
  const [value, setValue] = useState(lines.join("\n"));
  const [saved, setSaved] = useState(false);
  return (
    <div className={styles.settingForm}>
      <label className={styles.field}>
        <span>ads.txt lines (one per line)</span>
        <textarea className={styles.textarea} rows={5} value={value} onChange={(event) => setValue(event.target.value)} spellCheck={false} />
        <span className={styles.help}>Only if your ad network asks you to add ads.txt lines. Paste them exactly as given.</span>
      </label>
      <div className={styles.formActions}>
        <button type="button" className={styles.button} disabled={busy} onClick={async () => setSaved((await run({ action: "adsTxt", adsTxt: value })).ok)}>Save</button>
        <a className={styles.buttonGhost} href="/ads.txt" target="_blank" rel="noreferrer">Open /ads.txt</a>
      </div>
      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
      {saved ? <p className={styles.help} role="status">Saved.</p> : null}
    </div>
  );
}
