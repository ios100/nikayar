export type Language = "fa" | "en";
export type Repeat = "none" | "daily" | "weekly" | "monthly" | "yearly";
export type Reminder = {
  enabled: boolean;
  offsets: number[];
  repeats: number;
  interval: number;
  sound: "chime" | "bell" | "soft" | "none";
};
export type Subtask = {
  id: string;
  title: string;
  done: boolean;
  dueDate: string;
  notes: string;
};
export type Project = {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: string;
  status: "active" | "pending" | "finished" | "archived";
  pendingReason: string;
  pinned: boolean;
  order: number;
  createdAt: string;
  deletedAt?: string;
};
export type Task = {
  id: string;
  projectId: string;
  title: string;
  notes: string;
  type: "feature" | "bug" | "idea" | "maintenance";
  kind: "task" | "event" | "appointment" | "occasion";
  priority: "high" | "medium" | "low";
  dueDate: string;
  dueTime: string;
  endTime: string;
  repeat: Repeat;
  repeatEvery: number;
  reminder: Reminder | null;
  tags: string[];
  subtasks: Subtask[];
  done: boolean;
  completedAt?: string;
  createdAt: string;
  order: number;
  deletedAt?: string;
  seriesId?: string;
  repeatAnchor?: string;
};
export type TaskSchedule = Pick<Task, "dueDate" | "dueTime" | "endTime">;
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type WeeklySchedule = {
  startDate: string;
  endDate: string;
  weekdays: Weekday[];
};
export const MAX_WORKSPACE_TASKS = 100_000;
const MAX_WORKSPACE_BYTES = 32 * 1024 * 1024;
const validDate = (date: string) =>
  typeof date === "string" && (date === "" || (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
  ));
const validTime = (time: string) =>
  typeof time === "string" && (time === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(time));
export type Template = {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: string;
  tasks: Task[];
};
export type Settings = {
  language: Language;
  theme: "dark" | "light" | "system";
  country: string;
  timeZone: string;
  calendar: "auto" | "persian" | "gregory";
  fontFa: string;
  fontEn: string;
  showUsage: boolean;
  reminder: Reminder;
  closeToTray: boolean;
  weekStart: "auto" | "saturday" | "sunday" | "monday";
  syncUrl: string;
};
export type Workspace = {
  schema: 1;
  projects: Project[];
  tasks: Task[];
  templates: Template[];
  settings: Settings;
  focusMinutes: number;
  updatedAt: string;
};
export const uid = () => crypto.randomUUID();
export const defaultReminder: Reminder = {
  enabled: true,
  offsets: [0, 60],
  repeats: 1,
  interval: 15,
  sound: "chime",
};
export const defaults: Settings = {
  language: "fa",
  theme: "dark",
  country: "IR",
  timeZone: "Asia/Tehran",
  calendar: "auto",
  fontFa: "Vazirmatn",
  fontEn: "Inter",
  showUsage: true,
  reminder: defaultReminder,
  closeToTray: true,
  weekStart: "auto",
  syncUrl: "http://127.0.0.1:8787",
};
export const countries = [
  { code: "IR", fa: "ایران", en: "Iran", zone: "Asia/Tehran" },
  { code: "AF", fa: "افغانستان", en: "Afghanistan", zone: "Asia/Kabul" },
  { code: "US", fa: "آمریکا", en: "United States", zone: "America/New_York" },
  { code: "GB", fa: "بریتانیا", en: "United Kingdom", zone: "Europe/London" },
  { code: "DE", fa: "آلمان", en: "Germany", zone: "Europe/Berlin" },
  { code: "AE", fa: "امارات", en: "United Arab Emirates", zone: "Asia/Dubai" },
  { code: "TR", fa: "ترکیه", en: "Türkiye", zone: "Europe/Istanbul" },
  { code: "CA", fa: "کانادا", en: "Canada", zone: "America/Toronto" },
  { code: "AU", fa: "استرالیا", en: "Australia", zone: "Australia/Sydney" },
  { code: "IN", fa: "هند", en: "India", zone: "Asia/Kolkata" },
  { code: "JP", fa: "ژاپن", en: "Japan", zone: "Asia/Tokyo" },
  { code: "CN", fa: "چین", en: "China", zone: "Asia/Shanghai" },
  { code: "SA", fa: "عربستان", en: "Saudi Arabia", zone: "Asia/Riyadh" },
];
export function blank(): Workspace {
  return {
    schema: 1,
    projects: [],
    tasks: [],
    templates: [],
    settings: structuredClone(defaults),
    focusMinutes: 0,
    updatedAt: new Date().toISOString(),
  };
}
export function dateKey(date = new Date(), zone = "Asia/Tehran"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    calendar: "gregory",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((k) => parts.find((p) => p.type === k)?.value)
    .join("-");
}
export const addDays = (day: string, amount: number) => {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
};
// Return the complete set of dates, or null when the batch would exceed capacity.
export function weeklyDates(
  { startDate, endDate, weekdays }: WeeklySchedule,
  limit = MAX_WORKSPACE_TASKS,
): string[] | null {
  if (
    !startDate || !endDate || !weekdays.length || startDate > endDate ||
    !validDate(startDate) || !validDate(endDate)
  ) return [];

  const dayMs = 86_400_000;
  const first = new Date(`${startDate}T00:00:00Z`);
  const last = Date.parse(`${endDate}T00:00:00Z`);
  const offsets = [...new Set(weekdays)]
    .map((weekday) => (weekday - first.getUTCDay() + 7) % 7)
    .sort((a, b) => a - b);
  const dates: string[] = [];
  for (let week = first.getTime(); week <= last; week += 7 * dayMs) {
    for (const offset of offsets) {
      const time = week + offset * dayMs;
      if (time > last) break;
      if (dates.length >= limit) return null;
      dates.push(new Date(time).toISOString().slice(0, 10));
    }
  }
  return dates;
}
export function newProject(name: string, order = 0): Project {
  return {
    id: uid(),
    name: name.trim(),
    description: "",
    emoji: "📁",
    color: "#55cc7c",
    status: "active",
    pendingReason: "",
    pinned: false,
    order,
    createdAt: new Date().toISOString(),
  };
}
export function newTask(projectId: string, title = "", date = ""): Task {
  return {
    id: uid(),
    projectId,
    title,
    notes: "",
    type: "feature",
    kind: "task",
    priority: "medium",
    dueDate: date,
    dueTime: "",
    endTime: "",
    repeat: "none",
    repeatEvery: 1,
    reminder: null,
    tags: [],
    subtasks: [],
    done: false,
    createdAt: new Date().toISOString(),
    order: Date.now(),
  };
}
export const visibleProjects = (w: Workspace) =>
  w.projects.filter((p) => !p.deletedAt && p.status !== "archived");
export const activeTasks = (w: Workspace, projectId?: string) =>
  w.tasks.filter(
    (t) =>
      !t.deletedAt &&
      (!projectId || t.projectId === projectId) &&
      w.projects.some(
        (p) => p.id === t.projectId && !p.deletedAt && p.status !== "archived",
      ),
  );
export function progress(tasks: Task[]) {
  let total = 0,
    done = 0;
  for (const t of tasks.filter((t) => !t.deletedAt)) {
    total++;
    if (t.done) done++;
    for (const s of t.subtasks) {
      total++;
      if (s.done) done++;
    }
  }
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}
export function finishProjectIfComplete(w: Workspace, projectId: string): void {
  const project = w.projects.find((p) => p.id === projectId);
  if (project?.status !== "active" || project.deletedAt) return;
  const { total, done } = progress(w.tasks.filter((t) => t.projectId === projectId));
  if (total > 0 && done === total) project.status = "finished";
}
export function toggleTask(w: Workspace, id: string): Workspace {
  const copy = structuredClone(w);
  const task = copy.tasks.find((t) => t.id === id);
  if (!task) return w;
  task.done = !task.done;
  task.completedAt = task.done ? new Date().toISOString() : undefined;
  task.subtasks.forEach((s) => (s.done = task.done));
  if (task.done) finishProjectIfComplete(copy, task.projectId);
  return copy;
}
export function saveTask(
  w: Workspace,
  task: Task,
  projects: string[],
  editing = false,
  extraSchedules: TaskSchedule[] = [],
): Workspace {
  if (!task.title.trim() || !projects.length)
    throw new Error("Title and project are required");
  const copy = structuredClone(w);
  if (editing) {
    const index = copy.tasks.findIndex((t) => t.id === task.id);
    if (index < 0) throw new Error("Task not found");
    const completedSubtask = task.subtasks.some(
      (subtask) =>
        subtask.done &&
        !copy.tasks[index].subtasks.some((previous) => previous.id === subtask.id && previous.done),
    );
    copy.tasks[index] = {
      ...structuredClone(task),
      title: task.title.trim(),
      projectId: projects[0],
    };
    for (const id of projects.slice(1)) {
      const duplicate = structuredClone(task);
      duplicate.id = uid();
      duplicate.projectId = id;
      duplicate.subtasks.forEach((s) => (s.id = uid()));
      copy.tasks.push(duplicate);
    }
    if (completedSubtask) finishProjectIfComplete(copy, projects[0]);
  } else {
    const schedules: TaskSchedule[] = [
      { dueDate: task.dueDate, dueTime: task.dueTime, endTime: task.endTime },
      ...extraSchedules,
    ];
    if (extraSchedules.length) {
      if (schedules.some(({ dueDate }) => !dueDate))
        throw new Error("Each schedule needs a date");
      if (schedules.some(({ dueDate, dueTime, endTime }) =>
        !validDate(dueDate) || !validTime(dueTime) || !validTime(endTime),
      )) throw new Error("Invalid schedule");
      const unique = new Set(schedules.map(({ dueDate, dueTime, endTime }) =>
        `${dueDate}|${dueTime}|${endTime}`,
      ));
      if (unique.size !== schedules.length)
        throw new Error("Duplicate schedules");
      if (copy.tasks.length + schedules.length * projects.length > MAX_WORKSPACE_TASKS)
        throw new Error("Workspace limit exceeded");
    }
    const encoder = extraSchedules.length ? new TextEncoder() : null;
    let remainingBytes = encoder
      ? MAX_WORKSPACE_BYTES - encoder.encode(JSON.stringify(copy)).length
      : 0;
    for (const id of projects) {
      if (!copy.projects.some((p) => p.id === id && !p.deletedAt))
        throw new Error("Project not found");
      for (const { dueDate, dueTime, endTime } of schedules) {
        const duplicate = structuredClone(task);
        duplicate.id = uid();
        duplicate.title = task.title.trim();
        duplicate.projectId = id;
        duplicate.dueDate = dueDate;
        duplicate.dueTime = dueTime;
        duplicate.endTime = endTime;
        duplicate.subtasks.forEach((s) => (s.id = uid()));
        if (encoder) {
          remainingBytes -= encoder.encode(JSON.stringify(duplicate)).length + Number(copy.tasks.length > 0);
          if (remainingBytes < 0) throw new Error("Workspace limit exceeded");
        }
        copy.tasks.push(duplicate);
      }
    }
  }
  return copy;
}
export function dueGroup(task: Task, today: string) {
  if (!task.dueDate) return "undated";
  if (task.dueDate < today) return "late";
  if (task.dueDate === today) return "today";
  if (task.dueDate <= addDays(today, 7)) return "week";
  return "later";
}
export function saveTemplate(
  w: Workspace,
  project: Project,
  name: string,
): Workspace {
  const copy = structuredClone(w);
  copy.templates.push({
    id: uid(),
    name,
    description: project.description,
    emoji: project.emoji,
    color: project.color,
    tasks: structuredClone(activeTasks(w, project.id)).map((t) => ({
      ...t,
      done: false,
      completedAt: undefined,
      deletedAt: undefined,
      dueDate: "",
      dueTime: "",
      subtasks: t.subtasks.map((s) => ({ ...s, done: false, dueDate: "" })),
    })),
  });
  return copy;
}
export function useTemplate(
  w: Workspace,
  template: Template,
  name: string,
): Workspace {
  const copy = structuredClone(w);
  const project = {
    ...newProject(name, copy.projects.length),
    description: template.description,
    emoji: template.emoji,
    color: template.color,
  };
  copy.projects.push(project);
  for (const task of template.tasks) {
    const t = structuredClone(task);
    t.id = uid();
    t.projectId = project.id;
    t.seriesId = undefined;
    t.repeatAnchor = undefined;
    t.subtasks.forEach((s) => (s.id = uid()));
    copy.tasks.push(t);
  }
  return copy;
}
export function markdown(w: Workspace, project: Project) {
  const escape = (s: string) =>
    s.replace(/[\r\n]/g, " ").replace(/([\\`*_\[\]<>])/g, "\\$1");
  return (
    `# ${escape(project.name)}\n\n${project.description}\n\n` +
    activeTasks(w, project.id)
      .filter((t) => !t.done)
      .map(
        (t) =>
          `- [ ] ${escape(t.title)}${t.dueDate ? ` (${t.dueDate}${t.dueTime ? " " + t.dueTime : ""})` : ""}\n${t.subtasks
            .filter((s) => !s.done)
            .map((s) => `  - [ ] ${escape(s.title)}\n`)
            .join(
              "",
            )}${t.notes ? "  " + t.notes.split("\n").map(escape).join("\n  ") + "\n" : ""}`,
      )
      .join("\n")
  );
}
export function validateReminder(r: Reminder) {
  if (
    !r ||
    typeof r.enabled !== "boolean" ||
    !Array.isArray(r.offsets) ||
    !r.offsets.length ||
    r.offsets.length > 20 ||
    r.offsets.some((x) => !Number.isInteger(x) || x < 0 || x > 525600) ||
    !Number.isInteger(r.repeats) ||
    r.repeats < 1 ||
    r.repeats > 20 ||
    !Number.isInteger(r.interval) ||
    r.interval < 1 ||
    r.interval > 10080 ||
    !["chime", "bell", "soft", "none"].includes(r.sound)
  )
    throw new Error("Invalid reminder");
}
export function parseWorkspace(input: unknown): Workspace {
  const w = input as Workspace;
  const text = (s: unknown, max = 50000) =>
    typeof s === "string" && s.length <= max;
  if (
    !w ||
    w.schema !== 1 ||
    !Array.isArray(w.projects) ||
    !Array.isArray(w.tasks) ||
    !w.settings ||
    !Array.isArray(w.templates)
  )
    throw new Error("Invalid Nikayar backup");
  if (
    w.projects.length > 10000 ||
    w.tasks.length > MAX_WORKSPACE_TASKS ||
    w.templates.length > 1000
  )
    throw new Error("Workspace limit exceeded");
  if (
    !Number.isFinite(w.focusMinutes) ||
    w.focusMinutes < 0 ||
    !text(w.updatedAt, 100)
  )
    throw new Error("Invalid workspace metadata");
  const ids = new Set<string>();
  const check = (id: string) => {
    if (!text(id, 200) || !id || ids.has(id))
      throw new Error("Duplicate or invalid ID");
    ids.add(id);
  };
  for (const p of w.projects) {
    check(p.id);
    if (
      !text(p.name, 200) ||
      !p.name.trim() ||
      !text(p.description) ||
      !text(p.emoji, 30) ||
      !/^#[0-9a-fA-F]{6}$/.test(p.color) ||
      !["active", "pending", "finished", "archived"].includes(p.status) ||
      typeof p.pinned !== "boolean" ||
      !Number.isFinite(p.order) ||
      !text(p.pendingReason)
    )
      throw new Error("Invalid project");
  }
  const checkTask = (t: Task, template = false) => {
    if (!template) check(t.id);
    if (
      !text(t.title, 500) ||
      !t.title.trim() ||
      !text(t.notes) ||
      !Array.isArray(t.subtasks) ||
      t.subtasks.length > 1000 ||
      (!template && !w.projects.some((p) => p.id === t.projectId)) ||
      !["feature", "bug", "idea", "maintenance"].includes(t.type) ||
      !["high", "medium", "low"].includes(t.priority) ||
      !["task", "event", "appointment", "occasion"].includes(t.kind) ||
      !validDate(t.dueDate) ||
      !validTime(t.dueTime) ||
      !validTime(t.endTime) ||
      typeof t.done !== "boolean" ||
      !Number.isFinite(t.order) ||
      !Array.isArray(t.tags) ||
      t.tags.length > 100 ||
      t.tags.some((x) => !text(x, 200))
    )
      throw new Error("Invalid task");
    if (
      !["none", "daily", "weekly", "monthly", "yearly"].includes(t.repeat) ||
      !Number.isInteger(t.repeatEvery) ||
      t.repeatEvery < 1 ||
      t.repeatEvery > 365
    )
      throw new Error("Invalid recurrence");
    if (t.reminder !== null) validateReminder(t.reminder);
    for (const sub of t.subtasks) {
      if (!template) check(sub.id);
      if (
        !text(sub.title, 500) ||
        !text(sub.notes) ||
        !validDate(sub.dueDate) ||
        typeof sub.done !== "boolean"
      )
        throw new Error("Invalid subtask");
    }
  };
  w.tasks.forEach((task) => checkTask(task));
  for (const template of w.templates) {
    check(template.id);
    if (
      !text(template.name, 200) ||
      !template.name.trim() ||
      !text(template.description) ||
      !text(template.emoji, 30) ||
      !/^#[0-9a-fA-F]{6}$/.test(template.color) ||
      !Array.isArray(template.tasks) ||
      template.tasks.length > 10000
    )
      throw new Error("Invalid template");
    template.tasks.forEach((task) => checkTask(task, true));
  }
  const s = { ...structuredClone(defaults), ...w.settings };
  validateReminder(s.reminder);
  if (
    !["fa", "en"].includes(s.language) ||
    !["system", "dark", "light"].includes(s.theme) ||
    !["auto", "persian", "gregory"].includes(s.calendar) ||
    !["auto", "saturday", "sunday", "monday"].includes(s.weekStart) ||
    !["Vazirmatn", "Noto Sans Arabic", "Noto Naskh Arabic"].includes(
      s.fontFa,
    ) ||
    !["Inter", "Roboto", "Vazirmatn"].includes(s.fontEn) ||
    !text(s.country, 5) ||
    !text(s.syncUrl, 2048) ||
    typeof s.closeToTray !== "boolean" ||
    typeof s.showUsage !== "boolean"
  )
    throw new Error("Invalid settings");
  new Intl.DateTimeFormat("en", { timeZone: s.timeZone }).format();
  return { ...w, settings: s };
}
export function calendarParts(day: string, calendar: string) {
  const parts = new Intl.DateTimeFormat("en-US-u-nu-latn", {
    calendar,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  }).formatToParts(new Date(day + "T12:00:00Z"));
  return {
    year: Number(parts.find((x) => x.type === "year")?.value),
    month: Number(parts.find((x) => x.type === "month")?.value),
    day: Number(parts.find((x) => x.type === "day")?.value),
  };
}
export function monthStart(day: string, calendar: string) {
  return addDays(day, 1 - calendarParts(day, calendar).day);
}
export function nextMonth(day: string, calendar: string, delta: number) {
  const first = monthStart(day, calendar);
  return delta > 0
    ? monthStart(addDays(first, 32), calendar)
    : monthStart(addDays(first, -1), calendar);
}
export function persianYearEnd(day: string): string {
  const calendar = "persian";
  const { month } = calendarParts(day, calendar);
  let cursor = day;
  for (let remaining = 13 - month; remaining > 0; remaining--) {
    cursor = nextMonth(cursor, calendar, 1);
  }
  return addDays(cursor, -1);
}
export function calendarCells(
  day: string,
  calendar: string,
  weekStart: number,
) {
  const first = monthStart(day, calendar);
  const dow = new Date(first + "T12:00:00Z").getUTCDay();
  const start = addDays(first, -((dow - weekStart + 7) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
export function demo(language: Language = "fa"): Workspace {
  const w = blank();
  w.settings.language = language;
  const fa = language === "fa";
  const today = dateKey();
  const names = fa
    ? [
        "پیگیری عادت‌ها",
        "برنامه‌ریز بودجه",
        "دفتر آشپزی",
        "ویجت آب‌وهوا",
        "نقشهٔ مسیر",
        "مرتب‌ساز عکس",
      ]
    : [
        "Habit Tracker",
        "Budget Planner",
        "Recipe Box",
        "Weather Widget",
        "Trail Map",
        "Photo Sorter",
      ];
  const desc = fa
    ? [
        "عادت‌های روزانه و یادآورها",
        "هزینه‌های ماهانه در یک نگاه",
        "دستورهای غذا و فهرست خرید",
        "پیش‌بینی آب‌وهوا روی دسکتاپ",
        "مسیرهای پیاده‌روی آفلاین",
        "عکس‌ها به ترتیب تاریخ",
      ]
    : [
        "Daily streaks and reminders",
        "Monthly spending at a glance",
        "Saved recipes and shopping lists",
        "Forecast on the desktop",
        "Offline hiking routes",
        "Group photos by date and place",
      ];
  const emojis = ["🌱", "💰", "🍲", "🌤️", "🗺️", "🖼️"];
  const colors = [
    "#43d577",
    "#e6bc36",
    "#db8a52",
    "#47bcef",
    "#78c847",
    "#b145ef",
  ];
  names.forEach((n, i) =>
    w.projects.push({
      ...newProject(n, i),
      description: desc[i],
      emoji: emojis[i],
      color: colors[i],
      status: i === 3 ? "finished" : i === 2 || i === 4 ? "pending" : "active",
      pendingReason: fa
        ? "در انتظار تأیید انتشار"
        : "Waiting for store approval",
    }),
  );
  const titles = fa
    ? [
        [
          "رفع بازنشانی زنجیره در نیمه‌شب",
          "نمودار خلاصهٔ هفتگی",
          "انتخاب صدای یادآوری",
          "خروجی تاریخچه",
          "تنظیم اعلان‌ها",
        ],
        [
          "اصلاح جمع هزینه‌های دسته‌بندی",
          "هزینه‌های تکرارشونده",
          "تقسیم صورت‌حساب",
          "بودجهٔ ماهانه",
          "دسته‌بندی هزینه‌ها",
        ],
        ["تأیید انتشار برنامه", "طراحی فهرست غذا", "افزودن دستور پخت"],
        ["اتصال سرویس هواشناسی", "نمایش پیش‌بینی", "تکمیل طراحی"],
        ["تأیید صفحهٔ فروشگاه", "آماده‌سازی مسیرها"],
        [
          "خواندن تاریخ هر عکس",
          "پیدا کردن عکس‌های تکراری",
          "لغو آخرین مرتب‌سازی",
          "ساخت آلبوم",
        ],
      ]
    : [
        [
          "Fix streak resetting at midnight",
          "Weekly summary chart",
          "Reminder sound picker",
          "Export history as CSV",
          "Notification settings",
        ],
        [
          "Category totals off by one cent",
          "Recurring expenses",
          "Split a bill between people",
          "Monthly budget",
          "Expense categories",
        ],
        ["App review approval", "Design recipe list", "Add recipes"],
        ["Connect weather service", "Show forecast", "Complete design"],
        ["Store listing approval", "Prepare routes"],
        [
          "Read the date from each photo",
          "Duplicate finder",
          "Undo the last sort",
          "Build album",
        ],
      ];
  titles.forEach((list, i) =>
    list.forEach((title, j) => {
      const t = newTask(
        w.projects[i].id,
        title,
        j < 3
          ? addDays(
              today,
              i === 0
                ? j === 0
                  ? -1
                  : j === 1
                    ? 3
                    : 0
                : i === 1
                  ? j * 5
                  : i === 5
                    ? j * 7 + 2
                    : 0,
            )
          : "",
      );
      t.priority = j === 0 ? "high" : j === 1 ? "medium" : "low";
      t.type = j === 0 && i < 2 ? "bug" : j === 2 ? "idea" : "feature";
      t.done = i === 3 || (i === 2 || i === 4 ? j > 0 : j > 2);
      if (t.done) t.completedAt = new Date().toISOString();
      if (i === 0 && j === 1)
        t.subtasks = [
          fa ? "انتخاب چیدمان نمودار" : "Pick the chart layout",
          fa ? "رسم ستون‌ها" : "Draw the bars",
          fa ? "افزودن جمع کل" : "Add the totals row",
        ].map((title, k) => ({
          id: uid(),
          title,
          done: k < 2,
          dueDate: "",
          notes: "",
        }));
      w.tasks.push(t);
    }),
  );
  return w;
}
