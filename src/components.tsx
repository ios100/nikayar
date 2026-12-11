import React, { useEffect, useRef, useState } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Bell,
  Check,
  CalendarDays,
} from "lucide-react";
import {
  Task,
  Reminder,
  defaultReminder,
  Settings,
  calendarParts,
  calendarCells,
  monthStart,
  nextMonth,
  dateKey,
  Language,
} from "./domain";
import { T } from "./i18n";

export function IconButton({
  label,
  onClick,
  children,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      className={"icon-button " + className}
      aria-label={label}
      title={label}
      onClick={onClick}
      {...rest}
    >
      {children}
    </button>
  );
}
export function Modal({
  title,
  children,
  onClose,
  footer,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const old = document.activeElement as HTMLElement;
    const handler = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll("[role=dialog]");
      if (ref.current !== dialogs[dialogs.length - 1]) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
      if (e.key === "Tab" && ref.current) {
        const focusable = Array.from(
          ref.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0],
          last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    setTimeout(() => {
      (
        (ref.current?.querySelector("[autofocus]") ||
          ref.current?.querySelector("input,button")) as HTMLElement
      )?.focus();
    }, 30);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = overflow;
      old?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={"modal " + (wide ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
      >
        <header className="modal-header">
          <h2>{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X />
          </IconButton>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  );
}
export function Field({
  label,
  children,
  required = false,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
  hint?: string;
}) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
        {required && <span className="required">*</span>}
      </span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Segments({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (s: string) => void;
  label?: string;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          className={value === o.value ? "selected" : ""}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
export function CheckBox({
  checked,
  onChange,
  label,
  priority = "medium",
  mixed = false,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  priority?: Task["priority"];
  mixed?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? "mixed" : checked}
      aria-label={label}
      className={`checkbox ${priority} ${checked ? "checked" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
    >
      {checked && <Check size={16} />}
    </button>
  );
}
export function Progress({ percent }: { percent: number }) {
  return (
    <div className="progress-with-label">
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          style={{
            width: `${percent}%`,
            background:
              percent === 100
                ? "#20df29"
                : percent < 35
                  ? "#ef9226"
                  : "linear-gradient(90deg,#b1bd14,#e5f127)",
          }}
        />
      </div>
      <b
        style={{
          color:
            percent === 100 ? "#36e53c" : percent < 35 ? "#eea24e" : "#d4e63b",
        }}
      >
        {percent}%
      </b>
    </div>
  );
}
export function ReminderFields({
  value,
  onChange,
  t,
}: {
  value: Reminder;
  onChange: (r: Reminder) => void;
  t: T;
}) {
  const [advance, setAdvance] = useState(1);
  const [unit, setUnit] = useState(60);
  const [offset, setOffset] = useState(value.offsets.join(", "));
  useEffect(
    () => setOffset(value.offsets.join(", ")),
    [value.offsets.join(",")],
  );
  const normalize = (s: string) =>
    s
      .replace(/[۰-۹٠-٩]/g, (c) =>
        String(c.charCodeAt(0) - (c.charCodeAt(0) > 1775 ? 1776 : 1632)),
      )
      .replace(/،/g, ",");
  return (
    <div className="reminder-fields">
      <label className="switch-row">
        <span>
          <Bell size={18} />
          {t("enableReminders")}
        </span>
        <input
          type="checkbox"
          checked={value.enabled}
          onChange={(e) => onChange({ ...value, enabled: e.target.checked })}
        />
      </label>
      {value.enabled && (
        <>
          <Field label={t("offsets")} hint={t("offsetsHelp")}>
            <input
              dir="ltr"
              value={offset}
              onChange={(e) => {
                setOffset(e.target.value);
                const text = normalize(e.target.value);
                if (/^\d+(\s*,\s*\d+)*\s*$/.test(text)) {
                  const values = text.split(",").map(Number);
                  if (
                    values.length <= 20 &&
                    values.every((n) => n >= 0 && n <= 525600)
                  )
                    onChange({ ...value, offsets: [...new Set(values)] });
                }
              }}
              onBlur={() => setOffset(value.offsets.join(", "))}
            />
          </Field>
          <div className="reminder-builder row">
            <input
              aria-label={t("before")}
              type="number"
              min={0}
              max={365}
              value={advance}
              onChange={(e) =>
                setAdvance(
                  Math.max(0, Math.min(365, Number(e.target.value) || 0)),
                )
              }
            />
            <select
              aria-label={t("choose")}
              value={unit}
              onChange={(e) => setUnit(Number(e.target.value))}
            >
              <option value={1}>{t("minutes")}</option>
              <option value={60}>{t("hours")}</option>
              <option value={1440}>{t("days")}</option>
            </select>
            <span>{t("before")}</span>
            <button
              type="button"
              className="quiet-button"
              disabled={value.offsets.length >= 20}
              onClick={() =>
                onChange({
                  ...value,
                  offsets: [
                    ...new Set([...value.offsets, advance * unit]),
                  ].sort((a, b) => b - a),
                })
              }
            >
              <Plus size={17} />
              {t("add")}
            </button>
          </div>
          <div className="reminder-chips">
            {value.offsets.map((minutes) => (
              <button
                type="button"
                className="badge"
                key={minutes}
                title={t("delete")}
                disabled={value.offsets.length === 1}
                onClick={() =>
                  onChange({
                    ...value,
                    offsets: value.offsets.filter((x) => x !== minutes),
                  })
                }
              >
                {minutes === 0
                  ? t("atTime")
                  : `${minutes % 1440 === 0 ? minutes / 1440 : minutes % 60 === 0 ? minutes / 60 : minutes} ${t(minutes % 1440 === 0 ? "days" : minutes % 60 === 0 ? "hours" : "minutes")} ${t("before")}`}
                <X size={12} />
              </button>
            ))}
          </div>
          <div className="form-grid">
            <Field label={t("reminderCount")}>
              <input
                type="number"
                min={1}
                max={20}
                value={value.repeats}
                onChange={(e) =>
                  onChange({
                    ...value,
                    repeats: Math.max(
                      1,
                      Math.min(20, Number(e.target.value) || 1),
                    ),
                  })
                }
              />
            </Field>
            <Field label={t("reminderInterval")}>
              <input
                type="number"
                min={1}
                max={10080}
                value={value.interval}
                onChange={(e) =>
                  onChange({
                    ...value,
                    interval: Math.max(
                      1,
                      Math.min(10080, Number(e.target.value) || 1),
                    ),
                  })
                }
              />
            </Field>
          </div>
          <Field label={t("sound")}>
            <select
              value={value.sound}
              onChange={(e) =>
                onChange({
                  ...value,
                  sound: e.target.value as Reminder["sound"],
                })
              }
            >
              <option value="chime">{t("chime")}</option>
              <option value="bell">{t("bell")}</option>
              <option value="soft">{t("soft")}</option>
              <option value="none">{t("silent")}</option>
            </select>
          </Field>
        </>
      )}
    </div>
  );
}
export const calendarFor = (settings: Settings) =>
  settings.calendar === "auto"
    ? settings.language === "fa"
      ? "persian"
      : "gregory"
    : settings.calendar;
export const localeFor = (language: Language) =>
  language === "fa" ? "fa-IR" : "en-US";
export function formatDay(day: string, settings: Settings, full = false) {
  if (!day) return "";
  return new Intl.DateTimeFormat(localeFor(settings.language), {
    calendar: calendarFor(settings),
    timeZone: "UTC",
    ...(full
      ? { weekday: "long", year: "numeric", month: "long", day: "numeric" }
      : { weekday: "short", month: "short", day: "numeric" }),
  }).format(new Date(day + "T12:00:00Z"));
}
export function CalendarGrid({
  cursor,
  onCursor,
  selected,
  onSelect,
  settings,
  t,
  counts = {},
  compact = false,
}: {
  cursor: string;
  onCursor: (s: string) => void;
  selected: string;
  onSelect: (s: string) => void;
  settings: Settings;
  t: T;
  counts?: Record<string, { total: number; done: number; colors: string[] }>;
  compact?: boolean;
}) {
  const cal = calendarFor(settings);
  const first = monthStart(cursor, cal);
  const currentMonth = calendarParts(first, cal).month;
  const weekStart =
    settings.weekStart === "auto"
      ? settings.language === "fa"
        ? 6
        : 0
      : settings.weekStart === "saturday"
        ? 6
        : settings.weekStart === "monday"
          ? 1
          : 0;
  const days = calendarCells(cursor, cal, weekStart);
  const locale = localeFor(settings.language);
  const today = dateKey(new Date(), settings.timeZone);
  return (
    <div className={"calendar-grid-wrap " + (compact ? "compact" : "")}>
      <div className="calendar-toolbar">
        <h3>
          {new Intl.DateTimeFormat(locale, {
            calendar: cal,
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date(first + "T12:00:00Z"))}
        </h3>
        <div className="row">
          <button
            type="button"
            className="quiet-button"
            onClick={() => {
              onCursor(today);
              onSelect(today);
            }}
          >
            {t("today")}
          </button>
          <IconButton
            label={t("previousMonth")}
            onClick={() => onCursor(nextMonth(cursor, cal, -1))}
          >
            {settings.language === "fa" ? <ChevronRight /> : <ChevronLeft />}
          </IconButton>
          <IconButton
            label={t("nextMonth")}
            onClick={() => onCursor(nextMonth(cursor, cal, 1))}
          >
            {settings.language === "fa" ? <ChevronLeft /> : <ChevronRight />}
          </IconButton>
        </div>
      </div>
      <div className="calendar-weekdays">
        {days.slice(0, 7).map((day) => (
          <span key={day}>
            {new Intl.DateTimeFormat(locale, {
              weekday: compact ? "narrow" : "short",
              timeZone: "UTC",
            }).format(new Date(day + "T12:00:00Z"))}
          </span>
        ))}
      </div>
      <div className="calendar-grid">
        {days.map((day) => {
          const p = calendarParts(day, cal);
          const count = counts[day];
          return (
            <button
              type="button"
              key={day}
              data-date={day}
              className={`calendar-day ${p.month !== currentMonth ? "outside" : ""} ${selected === day ? "is-selected" : ""} ${today === day ? "is-today" : ""}`}
              onClick={() => onSelect(day)}
            >
              <span>{p.day.toLocaleString(locale)}</span>
              {!compact && count && (
                <>
                  <small>
                    {count.total.toLocaleString(locale)} {t("task")}
                  </small>
                  <div className="calendar-dots">
                    {count.colors.slice(0, 5).map((c, i) => (
                      <i key={i} style={{ background: c }} />
                    ))}
                  </div>
                  {count.done > 0 && <Check size={13} className="day-check" />}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
export function DatePicker({
  value,
  onChange,
  settings,
  t,
  label = t("dateSelect"),
  referenceDate,
  fullDate = false,
}: {
  value: string;
  onChange: (s: string) => void;
  settings: Settings;
  t: T;
  label?: string;
  referenceDate?: string;
  fullDate?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(
    value || referenceDate || dateKey(new Date(), settings.timeZone),
  );
  return (
    <>
      <button
        type="button"
        className="date-input"
        onClick={() => {
          if (referenceDate) setCursor(value || referenceDate);
          setOpen(true);
        }}
        aria-label={label}
      >
        <span>{value ? formatDay(value, settings, fullDate) : t("dateSelect")}</span>
        <CalendarDays size={19} />
      </button>
      {open && (
        <Modal
          title={label}
          onClose={() => setOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                {t("clear")}
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => setOpen(false)}
              >
                {t("done")}
              </button>
            </>
          }
        >
          <CalendarGrid
            cursor={cursor}
            onCursor={setCursor}
            selected={value}
            onSelect={(day) => {
              onChange(day);
              setOpen(false);
            }}
            settings={settings}
            t={t}
            compact
          />
          <label className="field">
            <span className="field-label">ISO · YYYY-MM-DD</span>
            <input
              type="date"
              dir="ltr"
              value={value}
              onChange={(e) => {
                const day = e.currentTarget.value;
                if (!day || day.length === 10) onChange(day);
              }}
            />
          </label>
        </Modal>
      )}
    </>
  );
}
