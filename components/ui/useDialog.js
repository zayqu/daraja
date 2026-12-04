"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/components/LanguageProvider";
import styles from "./Dialog.module.css";

/**
 * One owner for confirmations in Daraja (replaces window.confirm/prompt).
 *
 *   const [dialog, ask] = useDialog();
 *   const { confirmed, reason } = await ask({ title, message, confirmLabel, tone });
 *   return <>{...}{dialog}</>;
 *
 * Options (all text already translated by the caller):
 * - title, message: what is about to happen.
 * - details: [[label, value]] facts to check (employer, deadline...).
 * - link: { href, label } opens the original advert in a new tab.
 * - checks: [label] every box must be ticked before confirming.
 * - reason: { label, placeholder, required, initial } a short text answer.
 * - fields: [{ name, label, type: "url" | "date" | "checkbox", required, initial, hint }]
 *   extra answers, returned as `values` ({ name: value }).
 * - tone: "danger" for destructive actions.
 * Native <dialog>: focus stays inside, Esc cancels. No form element inside, so it
 * can be rendered within a caller's own form.
 */
export default function useDialog() {
  const t = useT();
  const ref = useRef(null);
  const resolver = useRef(null);
  const [options, setOptions] = useState(null);
  const [ticked, setTicked] = useState([]);
  const [reason, setReason] = useState("");
  const [values, setValues] = useState({});

  useEffect(() => {
    const dialog = ref.current;
    if (options && dialog && !dialog.open) dialog.showModal();
  }, [options]);

  const finish = useCallback((confirmed) => {
    const trimmed = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])
    );
    const answer = { confirmed, reason: reason.trim(), values: trimmed };
    ref.current?.close();
    setOptions(null);
    resolver.current?.(answer);
    resolver.current = null;
  }, [reason, values]);

  const ask = useCallback((next) => {
    setTicked((next.checks || []).map(() => false));
    setReason(next.reason?.initial || "");
    setValues(Object.fromEntries((next.fields || []).map((field) => [
      field.name,
      field.type === "checkbox" ? Boolean(field.initial) : field.initial || "",
    ])));
    setOptions(next);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const checksDone = !options?.checks?.length || ticked.every(Boolean);
  const reasonDone = !options?.reason?.required || reason.trim().length > 0;
  const fieldsDone = (options?.fields || []).every((field) => {
    if (!field.required) return true;
    const value = values[field.name];
    return field.type === "checkbox" ? value === true : String(value || "").trim().length > 0;
  });
  const ready = checksDone && reasonDone && fieldsDone;

  const dialog = (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="daraja-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        finish(false);
      }}
    >
      {options ? (
        <div className={styles.body}>
          <h2 id="daraja-dialog-title">{options.title}</h2>
          {options.message ? <p className={styles.message}>{options.message}</p> : null}

          {options.details?.length ? (
            <dl className={styles.details}>
              {options.details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || "—"}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {options.link?.href ? (
            <a className={styles.link} href={options.link.href} target="_blank" rel="noreferrer nofollow">
              {options.link.label} ↗
            </a>
          ) : null}

          {options.checks?.length ? (
            <fieldset className={styles.checks}>
              <legend>{t("Confirm each check")}</legend>
              {options.checks.map((label, index) => (
                <label key={label}>
                  <input
                    type="checkbox"
                    checked={ticked[index] || false}
                    onChange={(event) =>
                      setTicked((current) => current.map((value, i) => (i === index ? event.target.checked : value)))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
          ) : null}

          {options.fields?.map((field) =>
            field.type === "checkbox" ? (
              <label key={field.name} className={styles.checkField}>
                <input
                  type="checkbox"
                  checked={values[field.name] || false}
                  onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.checked }))}
                />
                <span>{field.label}</span>
              </label>
            ) : (
              <label key={field.name} className={styles.reason}>
                <span>{field.label}{field.required ? "" : ` (${t("optional")})`}</span>
                <input
                  type={field.type || "text"}
                  value={values[field.name] || ""}
                  placeholder={field.placeholder || ""}
                  onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                />
                {field.hint ? <small className={styles.hint}>{field.hint}</small> : null}
              </label>
            )
          )}

          {options.reason ? (
            <label className={styles.reason}>
              <span>{options.reason.label}</span>
              <textarea
                rows={3}
                maxLength={500}
                value={reason}
                placeholder={options.reason.placeholder || ""}
                onChange={(event) => setReason(event.target.value)}
                autoFocus
              />
            </label>
          ) : null}

          <div className={styles.actions}>
            <button type="button" className={styles.cancel} onClick={() => finish(false)}>
              {options.cancelLabel || t("Cancel")}
            </button>
            <button
              type="button"
              className={options.tone === "danger" ? styles.danger : styles.confirm}
              disabled={!ready}
              onClick={() => finish(true)}
            >
              {options.confirmLabel || t("Confirm")}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );

  return [dialog, ask];
}
