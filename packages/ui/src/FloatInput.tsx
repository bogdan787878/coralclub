"use client";

import { useId, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./FloatInput.module.css";

/**
 * FloatInput: text input with its label inside the field (floats up on focus / value).
 * Единый компонент UI kit; раньше лежал в friend/ и брал стили из чужих модулей.
 */
export function FloatInput({
  label,
  value,
  onChange,
  placeholder,
  attention,
  inputMode,
  autoComplete,
  name,
  shake,
  hint,
  error,
  maxLength,
  type,
  trailing,
  onEnter,
  reveal,
}: {
  name?: string;
  shake?: boolean;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  attention?: boolean;
  inputMode?: "text" | "tel" | "email" | "numeric";
  autoComplete?: string;
  /** a short line under the field (what is wrong / what to type) */
  hint?: string;
  /** the value failed validation: red border and a red hint */
  error?: boolean;
  maxLength?: number;
  type?: "text" | "tel" | "email" | "password" | "search";
  /** an action inside the field at the right (a text button «Найти», a clear icon) */
  trailing?: ReactNode;
  /** Enter in the field (instead of submitting the form) — e.g. the same as the trailing button */
  onEnter?: () => void;
  /** password field: an eye button at the right shows / hides the password (its accessible labels) */
  reveal?: { show: string; hide: string };
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const eye =
    type === "password" && reveal ? (
      <button
        type="button"
        className={styles.eye}
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? reveal.hide : reveal.show}
        aria-pressed={shown}
        aria-controls={id}
      >
        <Icon name={shown ? "eyeOff" : "eye"} size={20} />
      </button>
    ) : null;
  const end = trailing ?? eye;
  return (
    <div className={`${styles.float} ${shake ? styles.shake : ""}`} data-field={name}>
      <div
        className={`${styles.floatBox} ${attention ? styles.floatBoxActive : ""} ${error ? styles.errorBox : ""} ${end ? styles.withTrailing : ""}`}
      >
        <input
          id={id}
          className={styles.floatInput}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder ?? " "}
          inputMode={inputMode}
          autoComplete={autoComplete}
          maxLength={maxLength}
          aria-invalid={error || undefined}
          type={type === "password" && shown ? "text" : type}
          onKeyDown={
            onEnter
              ? (e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  onEnter();
                }
              : undefined
          }
        />
        <label htmlFor={id} className={styles.floatLabel}>
          {label}
        </label>
        {end && <span className={styles.trailing}>{end}</span>}
      </div>
      {hint && (
        <p
          className={`${styles.floatHint} ${error ? styles.floatHintError : ""}`}
          role={error ? "alert" : undefined}
        >
          {hint}
        </p>
      )}
    </div>
  );
}
