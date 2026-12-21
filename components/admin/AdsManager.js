"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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

// The global switch for every ad on the site.
export function AdsMasterSwitch({ enabled, liveCount }) {
  const [dialog, ask] = useDialog();
  const { busy, error, run } = useAction();
  async function toggle() {
    const next = !enabled;
    const message = next
      ? `Ads that are switched on (${liveCount}) start showing on public pages within a minute.`
      : "Every ad stops showing within a minute. Your ads and settings are kept.";
    if (!(await ask({ title: next ? "Turn ads on?" : "Turn all ads off?", message, confirmLabel: next ? "Turn on" : "Turn off", tone: next ? undefined : "danger" })).confirmed) return;
    await run({ action: "master", enabled: next });
  }
  return (
    <div className={styles.settingRow}>
      <div className={styles.settingText}>
        <strong>Show ads on the site</strong>
        <span className={styles.help}>
          {enabled ? `On: ${liveCount} ad(s) switched on are showing.` : "Off: no ad and no ad network script loads anywhere."} Ads never load on sign-in, account, CV, admin, employer, posting or apply pages.
        </span>
      </div>
      <div className={styles.settingControl}>
        <button type="button" role="switch" aria-checked={enabled} aria-label="Show ads on the site" className={`${styles.toggle} ${enabled ? styles.toggleOn : ""}`} disabled={busy} onClick={toggle} />
        {error ? <span className={styles.errorText} role="alert">{error}</span> : null}
      </div>
      {dialog}
    </div>
  );
}

export function AdRowActions({ unit }) {
  const [dialog, ask] = useDialog();
  const { busy, error, run } = useAction();
  async function remove() {
    if (!(await ask({ title: `Remove "${unit.name}"?`, message: "It stops showing within a minute. You can add it again by pasting its code.", confirmLabel: "Remove", tone: "danger" })).confirmed) return;
    await run({ action: "delete", id: unit.id });
  }
  return (
    <div className={styles.rowActions}>
      <button type="button" role="switch" aria-checked={unit.enabled} aria-label={`Show ${unit.name}`} className={`${styles.toggle} ${unit.enabled ? styles.toggleOn : ""}`} disabled={busy} onClick={() => run({ action: "toggle", id: unit.id, enabled: !unit.enabled })} />
      <button type="button" className={styles.buttonDanger} disabled={busy} onClick={remove}>Remove</button>
      {error ? <span className={styles.errorText} role="alert">{error}</span> : null}
      {dialog}
    </div>
  );
}

// Add an ad: paste the network's code, check it, choose where it shows.
export function AddAdForm({ formats, placements, pageScopes }) {
  const { busy, error, setError, run } = useAction();
  const [code, setCode] = useState("");
  const [chosen, setChosen] = useState("");
  const [detected, setDetected] = useState(null);
  const [needsFormat, setNeedsFormat] = useState([]);
  const [form, setForm] = useState({ name: "", placement: "", pages: "all", extraHosts: "", image: "", link: "", alt: "", advertiser: "" });
  const [saved, setSaved] = useState("");
  const isImage = chosen === "direct-image";
  const format = detected ? formats[detected.format] : isImage ? formats["direct-image"] : null;
  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  async function check() {
    setSaved("");
    setDetected(null);
    const { ok, payload } = await run({ action: "check", code, format: chosen }, { refresh: false });
    if (!ok) {
      setNeedsFormat(payload.needsFormat || []);
      return;
    }
    setNeedsFormat([]);
    setError("");
    setDetected(payload);
    const allowed = formats[payload.format].placements;
    setForm((current) => ({ ...current, name: current.name || formats[payload.format].label, placement: allowed[0] }));
  }

  async function save() {
    const unit = isImage
      ? { name: form.name, format: "direct-image", placement: form.placement, params: { image: form.image, link: form.link, alt: form.alt, advertiser: form.advertiser } }
      : { name: form.name, format: detected.format, placement: form.placement, pages: form.pages, params: detected.params, extraHosts: form.extraHosts };
    const { ok } = await run({ action: "save", unit });
    if (ok) {
      setSaved("Saved. It is off until you switch it on in the list above.");
      setCode("");
      setDetected(null);
      setChosen("");
      setForm({ name: "", placement: "", pages: "all", extraHosts: "", image: "", link: "", alt: "", advertiser: "" });
    }
  }

  return (
    <div className={styles.settingForm}>
      <label className={styles.field}>
        <span>Type of ad (optional: Daraja recognises most codes)</span>
        <select className={styles.select} value={chosen} onChange={(event) => { setChosen(event.target.value); setDetected(null); setError(""); if (event.target.value === "direct-image") setForm((current) => ({ ...current, placement: formats["direct-image"].placements[0] })); }}>
          <option value="">Recognise from the code</option>
          {Object.entries(formats).map(([key, entry]) => <option key={key} value={key}>{entry.label}</option>)}
        </select>
      </label>

      {!isImage ? (
        <>
          <label className={styles.field}>
            <span>Paste the ad code from your ad network</span>
            <textarea className={styles.textarea} rows={7} value={code} onChange={(event) => setCode(event.target.value)} spellCheck={false} placeholder={'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-…"></script>'} />
            <span className={styles.help}>Daraja reads only the IDs and the script address from it and builds the ad itself. The pasted code is never stored or run.</span>
          </label>
          {needsFormat.length ? <p className={styles.help}>Choose the type above, then check again.</p> : null}
          <div className={styles.formActions}>
            <button type="button" className={styles.button} disabled={busy || !code.trim()} onClick={check}>Check code</button>
          </div>
        </>
      ) : null}

      {detected ? (
        <div className={styles.noticeBox}>
          <strong>{formats[detected.format].label}</strong>
          <ul className={styles.detailList}>
            {Object.entries(detected.params).map(([key, value]) => <li key={key}><span>{key}</span> {String(value)}</li>)}
          </ul>
          {detected.params.host ? <p className={styles.help}>The site will allow scripts only from {detected.params.host} for this ad. Check this is your network&apos;s address.</p> : null}
        </div>
      ) : null}

      {format ? (
        <>
          {isImage ? (
            <div className={styles.formGrid}>
              <label className={styles.field}><span>Image address (https)</span><input className={styles.input} value={form.image} onChange={update("image")} placeholder="https://…/banner.jpg" /></label>
              <label className={styles.field}><span>Opens (https)</span><input className={styles.input} value={form.link} onChange={update("link")} placeholder="https://advertiser.co.tz/offer" /></label>
              <label className={styles.field}><span>Image description</span><input className={styles.input} value={form.alt} onChange={update("alt")} placeholder="Bank account offer for graduates" /></label>
              <label className={styles.field}><span>Advertiser (optional)</span><input className={styles.input} value={form.advertiser} onChange={update("advertiser")} /></label>
            </div>
          ) : null}
          <div className={styles.formGrid}>
            <label className={styles.field}><span>Name (only you see it)</span><input className={styles.input} value={form.name} onChange={update("name")} /></label>
            <label className={styles.field}>
              <span>Where it appears</span>
              <select className={styles.select} value={form.placement} onChange={update("placement")}>
                {format.placements.map((key) => <option key={key} value={key}>{placements[key].label}</option>)}
              </select>
              <span className={styles.help}>{placements[form.placement]?.help}</span>
            </label>
            {form.placement === "site" ? (
              <label className={styles.field}>
                <span>Pages</span>
                <select className={styles.select} value={form.pages} onChange={update("pages")}>
                  {Object.entries(pageScopes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
            ) : null}
            {detected && detected.format.startsWith("adsense") === false ? (
              <label className={styles.field}>
                <span>Other addresses this ad needs (optional)</span>
                <input className={styles.input} value={form.extraHosts} onChange={update("extraHosts")} placeholder="cdn.network.com, ads.network.com" />
                <span className={styles.help}>Only if the ad does not show: host names your network says its ads load from, up to five.</span>
              </label>
            ) : null}
          </div>
          <div className={styles.formActions}>
            <button type="button" className={styles.buttonPrimary} disabled={busy || !form.placement} onClick={save}>Save ad</button>
          </div>
        </>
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
          <span>Google AdSense account (ca-pub-…)</span>
          <input className={styles.input} value={values.adsenseAccount} onChange={(event) => setValues({ ...values, adsenseAccount: event.target.value })} />
          <span className={styles.help}>Adds the google-adsense-account tag so Google can confirm the site.</span>
        </label>
        <label className={styles.field}>
          <span>Monetag site verification code</span>
          <input className={styles.input} value={values.monetag} onChange={(event) => setValues({ ...values, monetag: event.target.value })} />
          <span className={styles.help}>Only the code from Monetag&apos;s meta tag (content=&quot;…&quot;). Leave empty when not using Monetag.</span>
        </label>
      </div>
      <div className={styles.formActions}>
        <button type="button" className={styles.button} disabled={busy} onClick={async () => setSaved((await run({ action: "verification", verification: values })).ok)}>Save verification</button>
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
        <span>Lines for /ads.txt (one per line)</span>
        <textarea className={styles.textarea} rows={5} value={value} onChange={(event) => setValue(event.target.value)} spellCheck={false} />
        <span className={styles.help}>Your ad networks give you these lines, e.g. google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0.</span>
      </label>
      <div className={styles.formActions}>
        <button type="button" className={styles.button} disabled={busy} onClick={async () => setSaved((await run({ action: "adsTxt", adsTxt: value })).ok)}>Save ads.txt</button>
        <a className={styles.buttonGhost} href="/ads.txt" target="_blank" rel="noreferrer">Open /ads.txt</a>
      </div>
      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
      {saved ? <p className={styles.help} role="status">Saved.</p> : null}
    </div>
  );
}
