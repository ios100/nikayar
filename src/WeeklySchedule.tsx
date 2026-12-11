import { useMemo, useState, type ReactNode } from "react";
import { DatePicker, Field, formatDay, localeFor } from "./components";
import {
  dateKey,
  persianYearEnd,
  type Settings,
  type WeeklySchedule,
} from "./domain";
import type { T } from "./i18n";

const weekdays = [
  [6, "saturday"],
  [0, "sunday"],
  [1, "monday"],
  [2, "tuesday"],
  [3, "wednesday"],
  [4, "thursday"],
  [5, "friday"],
] as const;

function WeeklyDatePreview({
  dates,
  settings,
  t,
}: {
  dates: string[];
  settings: Settings;
  t: T;
}) {
  const [offset, setOffset] = useState(0);
  const pageSize = 120;
  const locale = localeFor(settings.language);
  const displayedDates = useMemo(
    () =>
      dates.slice(offset, offset + pageSize).map((date) => ({
        date,
        label: formatDay(date, settings, true),
      })),
    [dates, offset, settings],
  );

  return (
    <section className="weekly-preview" aria-label={t("weeklyPreview")}>
      <div className="weekly-preview-heading">
        <h3>{t("weeklyPreview")}</h3>
        <span role="status">
          {t("weeklyDateCount").replace(
            "{count}",
            dates.length.toLocaleString(locale),
          )}
        </span>
      </div>
      <ul
        className="weekly-preview-dates"
        tabIndex={0}
        aria-label={t("weeklyPreview")}
        key={offset}
      >
        {displayedDates.map(({ date, label }) => (
          <li key={date}>
            <time dateTime={date}>{label}</time>
          </li>
        ))}
      </ul>
      {dates.length > pageSize && (
        <div className="weekly-preview-pages">
          <button
            type="button"
            className="quiet-button"
            disabled={offset === 0}
            onClick={() => setOffset(offset - pageSize)}
          >
            {t("weeklyEarlierDates")}
          </button>
          <span>
            {(offset + 1).toLocaleString(locale)}–
            {Math.min(offset + pageSize, dates.length).toLocaleString(locale)}
          </span>
          <button
            type="button"
            className="quiet-button"
            disabled={offset + pageSize >= dates.length}
            onClick={() => setOffset(offset + pageSize)}
          >
            {t("weeklyLaterDates")}
          </button>
        </div>
      )}
    </section>
  );
}

export function WeeklyScheduleFields({
  schedule,
  onChange,
  dates,
  settings,
  children,
  t,
}: {
  schedule: WeeklySchedule;
  onChange: (patch: Partial<WeeklySchedule>) => void;
  dates: string[] | null;
  settings: Settings;
  children: ReactNode;
  t: T;
}) {
  const persianSettings = useMemo(
    () => ({ ...settings, calendar: "persian" as const }),
    [settings],
  );
  const today = dateKey(new Date(), settings.timeZone);
  const { startDate, endDate } = schedule;
  const reversed = startDate && endDate && startDate > endDate;
  const incomplete = !startDate || !endDate || !schedule.weekdays.length;
  const message = reversed
    ? "weeklyReversed"
    : incomplete
      ? "weeklyMissing"
      : dates === null
        ? "weeklyLimit"
        : "weeklyNoDates";

  return (
    <div className="weekly-schedule">
      <fieldset className="weekly-weekdays">
        <legend className="field-label">{t("weeklyDays")}</legend>
        <div className="weekly-weekday-options">
          {weekdays.map(([day, name]) => (
            <label key={day}>
              <input
                type="checkbox"
                checked={schedule.weekdays.includes(day)}
                onChange={(event) =>
                  onChange({
                    weekdays: event.currentTarget.checked
                      ? [...schedule.weekdays, day]
                      : schedule.weekdays.filter(
                          (selected) => selected !== day,
                        ),
                  })
                }
              />
              {t(name)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-grid">
        <Field label={t("weeklyStartDate")} required>
          <DatePicker
            label={t("weeklyStartDate")}
            referenceDate={today}
            fullDate
            value={startDate}
            onChange={(startDate) => onChange({ startDate })}
            settings={persianSettings}
            t={t}
          />
        </Field>
        <div>
          <Field label={t("weeklyEndDate")} required>
            <DatePicker
              label={t("weeklyEndDate")}
              referenceDate={startDate || today}
              fullDate
              value={endDate}
              onChange={(endDate) => onChange({ endDate })}
              settings={persianSettings}
              t={t}
            />
          </Field>
          {startDate && (
            <button
              type="button"
              className="quiet-button weekly-year-end"
              onClick={() => onChange({ endDate: persianYearEnd(startDate) })}
            >
              {t("weeklyYearEnd")}
            </button>
          )}
        </div>
        {children}
      </div>
      {dates?.length ? (
        <WeeklyDatePreview
          key={`${dates[0]}-${dates.at(-1)}-${dates.length}`}
          dates={dates}
          settings={persianSettings}
          t={t}
        />
      ) : (
        <p
          className={message === "weeklyMissing" ? "muted" : "inline-error"}
          role="status"
        >
          {t(message)}
        </p>
      )}
    </div>
  );
}
