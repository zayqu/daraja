"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import useDialog from "@/components/ui/useDialog";
import styles from "@/components/dashboard/dashboard.module.css";

async function send(url, method, body) {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    const payload = await response.json().catch(() => ({}));
    return { ok: response.ok, payload };
  } catch {
    return { ok: false, payload: { error: "Network problem. Please try again." } };
  }
}

// On/off switch used for "collect jobs" and "publish automatically".
export function SourceSwitch({ id, name, field, value, confirmOff, disabled = false }) {
  const [dialog, ask] = useDialog();
  const router = useRouter();
  const [on, setOn] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    const next = !on;
    if (!next && confirmOff && !(await ask({ title: `Turn off for ${name}?`, message: confirmOff, confirmLabel: "Turn off", tone: "danger" })).confirmed) return;
    setBusy(true);
    setError("");
    const { ok, payload } = await send(`/api/admin/sources/${id}`, "PATCH", { [field]: next });
    setBusy(false);
    if (!ok) {
      setError(payload.error || "Not saved");
      return;
    }
    setOn(next);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`${field === "enabled" ? "Collect jobs from" : "Publish automatically from"} ${name}`}
        className={`${styles.toggle} ${on ? styles.toggleOn : ""}`}
        disabled={busy || disabled}
        onClick={toggle}
      />
      {error ? <span className={styles.errorText} role="alert">{error}</span> : null}
      {dialog}
    </>
  );
}

const EMPTY = {
  name: "",
  url: "",
  listingPages: "",
  allowedHosts: "",
  detailPathPattern: "",
  titleSelector: "",
  descriptionSelector: "",
  recruiterName: "",
  countryFilter: "Tanzania",
  maxJobs: 50,
  reader: "",
};

// Add or edit a configurable job website (recruiter / careers page).
export function SourceForm({ source = null, onDone }) {
  const router = useRouter();
  const editing = Boolean(source?.id);
  const [values, setValues] = useState(
    source
      ? {
          name: source.name || "",
          url: source.url || "",
          listingPages: (source.discovery?.listingPages || []).join("\n"),
          allowedHosts: (source.discovery?.allowedHosts || []).join(", "),
          detailPathPattern: source.discovery?.detailPathPattern || "",
          titleSelector: source.detail?.titleSelector || "",
          descriptionSelector: source.detail?.descriptionSelector || "",
          recruiterName: source.recruiterName || "",
          countryFilter: source.countryFilter || "Tanzania",
          maxJobs: source.discovery?.maxJobs || 50,
          reader: source.reader || "",
        }
      : EMPTY
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The careers platform the jobs link belongs to (checked when it is entered).
  const [platform, setPlatform] = useState(source?.platformLabel ? { label: source.platformLabel } : null);
  const set = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const usesPlatform = Boolean(platform) && values.reader !== "website";

  async function checkLink() {
    if (!/^https:\/\//.test(values.url)) {
      setPlatform(null);
      return;
    }
    const { ok, payload } = await send("/api/admin/sources/detect", "POST", { url: values.url });
    const found = ok ? payload.platform : null;
    setPlatform(found);
    setValues((current) => ({ ...current, reader: found ? (current.reader === "website" ? "website" : "platform") : "website" }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { ok, payload } = editing
      ? await send(`/api/admin/sources/${source.id}`, "PATCH", { source: values })
      : await send("/api/admin/sources", "POST", values);
    setBusy(false);
    if (!ok) {
      setError(payload.error || "The source was not saved.");
      return;
    }
    if (!editing) setValues(EMPTY);
    onDone?.();
    router.refresh();
  }

  const field = (key, label, props = {}, help = "") => (
    <div className={`${styles.field} ${props.full ? styles.full : ""}`}>
      <label htmlFor={`source-${key}-${source?.id || "new"}`}>{label}</label>
      {props.multiline ? (
        <textarea
          id={`source-${key}-${source?.id || "new"}`}
          className={`${styles.textarea} ${styles.textareaSmall}`}
          value={values[key]}
          onChange={set(key)}
          placeholder={props.placeholder}
        />
      ) : (
        <input
          id={`source-${key}-${source?.id || "new"}`}
          className={styles.input}
          value={values[key]}
          onChange={set(key)}
          placeholder={props.placeholder}
          type={props.type || "text"}
          required={props.required}
        />
      )}
      {help ? <p className={styles.help}>{help}</p> : null}
    </div>
  );

  return (
    <form onSubmit={submit}>
      {error ? <p className={styles.alert} role="alert">{error}</p> : null}
      <div className={styles.formGrid}>
        {field("name", "Name", { required: true, placeholder: "e.g. Acme Recruitment" })}
        <div className={styles.field}>
          <label htmlFor={`source-url-${source?.id || "new"}`}>Careers or jobs page</label>
          <input
            id={`source-url-${source?.id || "new"}`}
            className={styles.input}
            value={values.url}
            onChange={set("url")}
            onBlur={checkLink}
            placeholder="https://"
            type="url"
            required
          />
          <p className={styles.help}>Paste the employer&apos;s careers link. Daraja checks whether it is on a careers platform it can read.</p>
        </div>
        <div className={styles.field}>
          <label htmlFor={`source-reader-${source?.id || "new"}`}>How Daraja reads it</label>
          <select
            id={`source-reader-${source?.id || "new"}`}
            className={styles.input}
            value={usesPlatform ? "platform" : "website"}
            onChange={set("reader")}
          >
            {platform ? <option value="platform">{platform.label} careers platform (recommended)</option> : null}
            <option value="website">Website reader (job pages on the site itself)</option>
          </select>
          <p className={styles.help}>
            {platform
              ? `This link is on ${platform.label}. Daraja reads its Tanzania vacancies directly from the platform.`
              : "No supported careers platform found in this link; the website reader is used."}
          </p>
        </div>
        {usesPlatform ? null : (
          <>
            {field("listingPages", "Pages that list the jobs", { multiline: true, full: true, placeholder: "https://example.co.tz/jobs?page=1\nhttps://example.co.tz/jobs?page=2" }, "One address per line. Leave empty to use the jobs page above.")}
            {field("allowedHosts", "Websites jobs may link to", { placeholder: "example.co.tz" }, "Comma separated. Defaults to the jobs page's website.")}
            {field("detailPathPattern", "Job link pattern", { placeholder: "^/jobs/" }, "Only links whose path matches are treated as job ads.")}
            {field("titleSelector", "Job title selector (optional)", { placeholder: "h1" })}
            {field("descriptionSelector", "Description selector (optional)", { placeholder: ".job-description" })}
          </>
        )}
        {field("recruiterName", usesPlatform ? "Employer name" : "Recruiter name", { placeholder: usesPlatform ? "Used when an advert names no employer" : "Shown as the source of the ad" })}
        {usesPlatform ? null : field("countryFilter", "Only keep jobs in")}
        {usesPlatform ? null : field("maxJobs", "Maximum jobs per run", { type: "number" })}
      </div>
      <div className={styles.formActions}>
        {onDone ? <button type="button" className={styles.button} onClick={onDone}>Cancel</button> : null}
        <button type="submit" className={styles.buttonPrimary} disabled={busy}>
          {busy ? "Saving…" : editing ? "Save source" : "Add source"}
        </button>
      </div>
    </form>
  );
}

// Test / Edit / Delete for one configurable source.
export function SourceActions({ source }) {
  const [dialog, ask] = useDialog();
  const router = useRouter();
  const [mode, setMode] = useState("");
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function test() {
    setBusy("test");
    setError("");
    setResult(null);
    setMode("test");
    const { ok, payload } = await send(`/api/admin/sources/${source.id}`, "POST", {});
    setBusy("");
    if (!ok) setError(payload.error || "The test failed");
    else setResult(payload);
  }

  async function remove() {
    if (!(await ask({ title: `Remove ${source.name}?`, message: "Daraja stops collecting from it. Jobs already on the site stay until they close.", confirmLabel: "Remove", tone: "danger" })).confirmed) return;
    setBusy("delete");
    const { ok, payload } = await send(`/api/admin/sources/${source.id}`, "DELETE", {});
    setBusy("");
    if (!ok) setError(payload.error || "Not removed");
    else router.refresh();
  }

  return (
    <div>
      <div className={styles.rowActions}>
        {source.configurable ? (
          <>
            <button type="button" className={styles.button} disabled={Boolean(busy)} onClick={test}>
              {busy === "test" ? "Testing…" : "Test"}
            </button>
            <button type="button" className={styles.button} onClick={() => setMode(mode === "edit" ? "" : "edit")}>
              Edit
            </button>
          </>
        ) : null}
        <button type="button" className={styles.buttonDanger} disabled={Boolean(busy)} onClick={remove}>
          Remove
        </button>
      </div>
      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
      {mode === "test" && result ? (
        <div className={styles.testResult}>
          <strong>
            Found {result.found} job{result.found === 1 ? "" : "s"}
            {result.health?.discovered ? ` (${result.health.discovered} links checked)` : ""}
          </strong>
          {result.sample.length ? (
            <ul>
              {result.sample.map((job, index) => (
                <li key={index}>
                  {job.title} — {job.company}
                  {job.deadline ? `, closes ${new Date(job.deadline).toLocaleDateString("en-GB")}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.help}>Nothing found. Check the listing pages and the job link pattern.</p>
          )}
          <p className={styles.help}>Nothing was saved. Switch the source on when the results look right. New vacancies are held for review until you allow automatic publication.</p>
        </div>
      ) : null}
      {mode === "edit" ? (
        <div className={styles.inlineForm}>
          <SourceForm source={source} onDone={() => setMode("")} />
        </div>
      ) : null}
      {dialog}
    </div>
  );
}
