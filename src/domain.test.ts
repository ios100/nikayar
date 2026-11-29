import { describe, it, expect } from "vitest";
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
  it("reschedules recurring tasks once and resets the new subtasks", () => {
    const w = workspace();
    const task = D.newTask(w.projects[0].id, "Daily", "2026-11-25");
    task.repeat = "daily";
    task.subtasks = [
      {
        id: D.uid(),
        title: "A",
        done: false,
        dueDate: "2026-11-25",
        notes: "",
      },
    ];
    w.tasks.push(task);
    const done = D.toggleTask(w, task.id, "2026-11-29");
    expect(done.tasks).toHaveLength(2);
    expect(done.tasks[1].dueDate).toBe("2026-11-30");
    expect(done.tasks[1].done).toBe(false);
    expect(done.tasks[1].subtasks[0].done).toBe(false);
    const redo = D.toggleTask(
      D.toggleTask(done, task.id, "2026-11-29"),
      task.id,
      "2026-11-29",
    );
    expect(redo.tasks).toHaveLength(2);
  });
  it("clamps month ends and handles leap years", () => {
    expect(D.shiftMonth("2024-01-31", 1)).toBe("2024-02-29");
    expect(D.shiftMonth("2024-02-29", 12)).toBe("2025-02-28");
    expect(D.nextDate("2026-11-29", "weekly", 2, "2026-11-29")).toBe(
      "2026-12-13",
    );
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
});

describe("recurrence and import regression cases", () => {
  it("keeps the original monthly day across February", () => {
    const w = workspace();
    const task = D.newTask(w.projects[0].id, "Month end", "2026-01-31");
    task.repeat = "monthly";
    w.tasks.push(task);
    const february = D.toggleTask(w, task.id, "2026-01-31");
    expect(february.tasks[1].dueDate).toBe("2026-02-28");
    const march = D.toggleTask(february, february.tasks[1].id, "2026-02-28");
    expect(march.tasks[2].dueDate).toBe("2026-03-31");
  });
  it("rejects malformed reminder settings and impossible dates", () => {
    const w = workspace();
    w.tasks.push(D.newTask(w.projects[0].id, "Appointment", "2026-02-30"));
    expect(() => D.parseWorkspace(w)).toThrow("Invalid task");
    w.tasks[0].dueDate = "2026-02-28";
    w.settings.reminder.repeats = 0;
    expect(() => D.parseWorkspace(w)).toThrow("Invalid reminder");
  });
});
