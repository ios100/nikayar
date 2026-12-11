import { describe, it, expect, vi } from "vitest";
import * as D from "./domain";
function workspace() {
  const w = D.blank();
  w.projects = [D.newProject("One"), D.newProject("Two")];
  return w;
}
describe("task management", () => {
  it("creates independent copies and independent subtasks across projects", () => {
    const w = workspace();
    const task = D.newTask(w.projects[0].id, "Plan");
    task.subtasks = [
      { id: D.uid(), title: "First", done: false, dueDate: "", notes: "" },
    ];
    const next = D.saveTask(
      w,
      task,
      w.projects.map((p) => p.id),
    );
    expect(next.tasks).toHaveLength(2);
    expect(next.tasks[0].id).not.toBe(next.tasks[1].id);
    expect(next.tasks[0].subtasks[0].id).not.toBe(next.tasks[1].subtasks[0].id);
    const done = D.toggleTask(next, next.tasks[0].id);
    expect(done.tasks[0].done).toBe(true);
    expect(done.tasks[1].done).toBe(false);
    expect(w.tasks).toHaveLength(0);
  });
  it("counts subtasks towards progress and excludes deleted items", () => {
    const w = workspace();
    const task = D.newTask(w.projects[0].id, "Plan");
    task.subtasks = [
      { id: D.uid(), title: "A", done: true, dueDate: "", notes: "" },
      { id: D.uid(), title: "B", done: false, dueDate: "", notes: "" },
    ];
    expect(D.progress([task])).toEqual({ total: 3, done: 1, percent: 33 });
    task.deletedAt = new Date().toISOString();
    expect(D.progress([task]).total).toBe(0);
  });
  it.each(["daily", "weekly", "monthly", "yearly"] as const)(
    "finishes %s tasks before, on and after the due date without creating copies",
    (repeat) => {
      vi.useFakeTimers();
      try {
        for (const date of ["2026-11-24", "2026-11-25", "2026-11-26"]) {
          vi.setSystemTime(new Date(`${date}T12:00:00Z`));
          const w = workspace();
          const task = D.newTask(w.projects[0].id, "Recurring", "2026-11-25");
          task.repeat = repeat;
          task.seriesId = task.id;
          task.repeatAnchor = task.dueDate;
          task.subtasks = [{ id: D.uid(), title: "A", done: false, dueDate: task.dueDate, notes: "" }];
          w.tasks.push(task);
          const done = D.toggleTask(w, task.id);
          expect(done.tasks).toHaveLength(1);
          expect(done.tasks[0]).toMatchObject({ id: task.id, done: true, repeat });
          expect(done.tasks[0].subtasks[0].done).toBe(true);
          expect(done.projects[0].status).toBe("finished");
          const reopened = D.toggleTask(done, task.id);
          expect(reopened.tasks[0].done).toBe(false);
          expect(D.toggleTask(reopened, task.id).tasks).toHaveLength(1);
        }
      } finally {
        vi.useRealTimers();
      }
    },
  );
  it("creates independently completable tasks for each supplied schedule and project", () => {
    const w = workspace();
    const task = { ...D.newTask(w.projects[0].id, "Report", "2026-12-14"), dueTime: "09:00", endTime: "10:00" };
    task.subtasks = [{ id: D.uid(), title: "A", done: false, dueDate: "", notes: "" }];
    const extra = { dueDate: "2026-12-21", dueTime: "11:00", endTime: "11:30" };
    const projects = w.projects.map((p) => p.id);
    const saved = D.saveTask(w, task, projects, false, [extra]);
    expect(saved.tasks).toHaveLength(4);
    for (const project of projects) {
      const tasks = D.activeTasks(saved, project);
      expect(tasks[0]).toMatchObject({ dueDate: task.dueDate, dueTime: task.dueTime, endTime: task.endTime });
      expect(tasks[1]).toMatchObject(extra);
    }
    expect(new Set(saved.tasks.map((t) => t.id)).size).toBe(4);
    expect(new Set(saved.tasks.map((t) => t.subtasks[0].id)).size).toBe(4);
    expect(D.toggleTask(saved, saved.tasks[0].id).tasks.map((t) => t.done)).toEqual([true, false, false, false]);
    expect(() => D.saveTask(w, task, projects, false, [extra, extra])).toThrow("Duplicate schedules");
    expect(() => D.saveTask(w, task, projects, false, [{ ...extra, dueDate: "" }])).toThrow("Each schedule needs a date");
    expect(w.tasks).toHaveLength(0);
  });
  it("classifies global dates at exact group boundaries", () => {
    const task = D.newTask("p", "x");
    const today = "2026-11-29";
    expect(D.dueGroup(task, today)).toBe("undated");
    for (const [day, group] of [
      ["2026-11-28", "late"],
      [today, "today"],
      ["2026-12-06", "week"],
      ["2026-12-07", "later"],
    ]) {
      task.dueDate = day;
      expect(D.dueGroup(task, today)).toBe(group);
    }
  });
  it("templates copy task content with fresh IDs and no due dates", () => {
    const w = workspace();
    w.tasks = [D.newTask(w.projects[0].id, "Repeat me", "2026-11-29")];
    w.tasks[0].done = true;
    const saved = D.saveTemplate(w, w.projects[0], "Launch");
    const next = D.useTemplate(saved, saved.templates[0], "New launch");
    expect(next.projects).toHaveLength(3);
    expect(next.tasks[1].done).toBe(false);
    expect(next.tasks[1].dueDate).toBe("");
    expect(next.tasks[1].id).not.toBe(w.tasks[0].id);
  });
  it("exports only outstanding parent and subtask checklists", () => {
    const w = workspace();
    w.tasks = [
      D.newTask(w.projects[0].id, "Open"),
      D.newTask(w.projects[0].id, "Done"),
    ];
    w.tasks[1].done = true;
    const md = D.markdown(w, w.projects[0]);
    expect(md).toContain("- [ ] Open");
    expect(md).not.toContain("- [ ] Done");
  });
  it("validates backups and rejects duplicate IDs and orphan tasks", () => {
    const w = workspace();
    w.tasks = [D.newTask(w.projects[0].id, "A")];
    expect(D.parseWorkspace(w)).toEqual(w);
    const bad = structuredClone(w);
    bad.tasks[0].projectId = "missing";
    expect(() => D.parseWorkspace(bad)).toThrow();
    bad.tasks[0].projectId = w.projects[0].id;
    bad.tasks[0].id = w.projects[0].id;
    expect(() => D.parseWorkspace(bad)).toThrow();
  });
});
describe("Persian and Gregorian calendars", () => {
  it("maps Nowruz to Farvardin 1 and constructs Saturday-aligned months", () => {
    expect(D.calendarParts("2026-03-21", "persian")).toEqual({
      year: 1405,
      month: 1,
      day: 1,
    });
    expect(D.monthStart("2026-04-04", "persian")).toBe("2026-03-21");
    const cells = D.calendarCells("2026-04-04", "persian", 6);
    expect(cells).toHaveLength(42);
    expect(new Date(cells[0] + "T12:00Z").getUTCDay()).toBe(6);
    expect(cells).toContain("2026-03-21");
  });
  it("navigates Persian year boundaries and Gregorian February", () => {
    expect(D.nextMonth("2026-03-21", "persian", -1)).toBe("2026-02-20");
    expect(D.nextMonth("2026-02-20", "persian", 1)).toBe("2026-03-21");
    expect(D.nextMonth("2024-02-01", "gregory", 1)).toBe("2024-03-01");
  });
  it("uses chosen time zones for date boundaries", () => {
    const time = new Date("2026-11-29T22:00:00Z");
    expect(D.dateKey(time, "Asia/Tehran")).toBe("2026-11-30");
    expect(D.dateKey(time, "America/New_York")).toBe("2026-11-29");
  });
  it("finds the last day of Esfand in both common and leap Jalali years", () => {
    expect(D.persianYearEnd("2024-03-20")).toBe("2025-03-20");
    expect(D.calendarParts(D.persianYearEnd("2025-03-19"), "persian")).toEqual({
      year: 1403, month: 12, day: 30,
    });
    expect(D.persianYearEnd("2025-03-21")).toBe("2026-03-20");
    expect(D.persianYearEnd("2026-03-20")).toBe("2026-03-20");
  });
});

describe("weekly task schedules", () => {
  const acrossNowruz: D.WeeklySchedule = {
    startDate: "2026-03-16", endDate: "2026-03-25", weekdays: [3, 1, 3],
  };

  it("sorts dates across Nowruz, includes both bounds, and deduplicates selected weekdays", () => {
    expect(D.weeklyDates(acrossNowruz)).toEqual([
      "2026-03-16", "2026-03-18", "2026-03-23", "2026-03-25",
    ]);
    expect(D.weeklyDates({ ...acrossNowruz, endDate: "2026-03-16" })).toEqual(["2026-03-16"]);
    expect(D.weeklyDates({
      startDate: "2026-03-07", endDate: "2026-03-16", weekdays: [1],
    })).toEqual(["2026-03-09", "2026-03-16"]);
  });

  it("accepts a whole Jalali year, including its leap day, and respects remaining task capacity", () => {
    const year: D.WeeklySchedule = {
      startDate: "2024-03-20", endDate: "2025-03-20", weekdays: [0, 1, 2, 3, 4, 5, 6],
    };
    const dates = D.weeklyDates(year, 366);
    expect(dates).toHaveLength(366);
    expect(dates?.[0]).toBe(year.startDate);
    expect(dates?.at(-1)).toBe(year.endDate);
    expect(D.weeklyDates(year, 365)).toBeNull();
    expect(D.weeklyDates(acrossNowruz, 0)).toBeNull();
  });

  it("returns no dates for a reversed, invalid or unmatched range", () => {
    expect(D.weeklyDates({ ...acrossNowruz, startDate: "" })).toEqual([]);
    expect(D.weeklyDates({ ...acrossNowruz, endDate: "2026-03-15" })).toEqual([]);
    expect(D.weeklyDates({ ...acrossNowruz, startDate: "2026-02-30" })).toEqual([]);
    expect(D.weeklyDates({ ...acrossNowruz, weekdays: [] })).toEqual([]);
    expect(D.weeklyDates({ ...acrossNowruz, startDate: "2026-03-17", endDate: "2026-03-17" })).toEqual([]);
  });

  it("rejects a scheduled batch that would exceed the native workspace size before changing tasks", () => {
    const w = workspace();
    const task = { ...D.newTask(w.projects[0].id, "Large entry", "2026-03-21"), notes: "ژ".repeat(50_000) };
    const extra = Array.from({ length: 335 }, (_, i) => ({
      dueDate: D.addDays(task.dueDate, i + 1), dueTime: "09:00", endTime: "",
    }));
    expect(() => D.saveTask(w, task, [task.projectId], false, extra)).toThrow("Workspace limit exceeded");
    expect(w.tasks).toHaveLength(0);
  });
});

describe("import regression cases", () => {
  it("rejects malformed reminder settings and impossible dates", () => {
    const w = workspace();
    w.tasks.push(D.newTask(w.projects[0].id, "Appointment", "2026-02-30"));
    expect(() => D.parseWorkspace(w)).toThrow("Invalid task");
    w.tasks[0].dueDate = "2026-02-28";
    w.settings.reminder.repeats = 0;
    expect(() => D.parseWorkspace(w)).toThrow("Invalid reminder");
  });
});
