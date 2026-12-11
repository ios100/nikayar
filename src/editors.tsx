import { useMemo, useState } from "react";
import { Plus, Trash2, Bell, StickyNote } from "lucide-react";
import {
  Task,
  TaskSchedule,
  WeeklySchedule,
  Project,
  Workspace,
  Reminder,
  newTask,
  newProject,
  uid,
  defaultReminder,
  saveTask,
  weeklyDates,
  MAX_WORKSPACE_TASKS,
  Template,
  useTemplate,
} from "./domain";
import { T } from "./i18n";
import {
  Modal,
  Field,
  DatePicker,
  IconButton,
  ReminderFields,
  CheckBox,
  Segments,
} from "./components";
import { WeeklyScheduleFields } from "./WeeklySchedule";

function TaskTimeFields({
  schedule,
  onChange,
  t,
  startLabel = t("dueTime"),
}: {
  schedule: TaskSchedule;
  onChange: (patch: Partial<TaskSchedule>) => void;
  t: T;
  startLabel?: string;
}) {
  return (
    <>
      <Field label={startLabel}>
        <input
          type="time"
          value={schedule.dueTime}
          onChange={(e) => onChange({ dueTime: e.target.value })}
        />
      </Field>
      <Field label={t("endTime")}>
        <input
          type="time"
          value={schedule.endTime}
          onChange={(e) => onChange({ endTime: e.target.value })}
        />
      </Field>
    </>
  );
}

function TaskScheduleFields({
  schedule,
  onChange,
  settings,
  t,
}: {
  schedule: TaskSchedule;
  onChange: (patch: Partial<TaskSchedule>) => void;
  settings: Workspace["settings"];
  t: T;
}) {
  return (
    <div className="form-grid date-row">
      <Field label={t("dueDate")}>
        <DatePicker
          value={schedule.dueDate}
          onChange={(dueDate) => onChange({ dueDate })}
          settings={settings}
          t={t}
        />
      </Field>
      <TaskTimeFields schedule={schedule} onChange={onChange} t={t} />
    </div>
  );
}

export function TaskEditor({
  workspace,
  initial,
  initialProject,
  date,
  onSave,
  onClose,
  t,
}: {
  workspace: Workspace;
  initial?: Task;
  initialProject?: string;
  date?: string;
  onSave: (w: Workspace) => void;
  onClose: () => void;
  t: T;
}) {
  const projects = workspace.projects.filter(
    (p) => !p.deletedAt && p.status !== "archived",
  );
  const [task, setTask] = useState<Task>(() =>
    structuredClone(
      initial ||
        newTask(initialProject || projects[0]?.id || "", "", date || ""),
    ),
  );
  const [selected, setSelected] = useState<string[]>(
    [task.projectId].filter(Boolean),
  );
  const [tagsText, setTagsText] = useState(task.tags.join(", "));
  const [error, setError] = useState("");
  const [showProjects, setShowProjects] = useState(false);
  const [extraSchedules, setExtraSchedules] = useState<(TaskSchedule & { id: string })[]>([]);
  const [weeklyMode, setWeeklyMode] = useState(false);
  const [weekly, setWeekly] = useState<WeeklySchedule>({
    startDate: date || "",
    endDate: "",
    weekdays: [],
  });
  const capacity = Math.floor(
    (MAX_WORKSPACE_TASKS - workspace.tasks.length) / Math.max(selected.length, 1),
  );
  const dates = useMemo(
    () => weeklyMode ? weeklyDates(weekly, capacity) : [],
    [weeklyMode, weekly, capacity],
  );
  const update = (patch: Partial<Task>) =>
    setTask((prev) => ({ ...prev, ...patch }));
  const submit = () => {
    try {
      const [firstDate, ...followingDates] = dates ?? [];
      if (weeklyMode && !firstDate) return;
      if (
        !weeklyMode &&
        extraSchedules.length &&
        (!task.dueDate || extraSchedules.some((row) => !row.dueDate))
      ) {
        setError(t("eachScheduleDate"));
        return;
      }
      if (!weeklyMode && task.repeat !== "none" && !task.dueDate) {
        setError(t("dueDate") + " · " + t("required"));
        return;
      }
      // Weekly dates are already materialized in the preview. Save them as independent tasks.
      const schedules = weeklyMode
        ? followingDates.map((dueDate) => ({
            dueDate,
            dueTime: task.dueTime,
            endTime: task.endTime,
          }))
        : extraSchedules;
      onSave(
        saveTask(
          workspace,
          {
            ...task,
            ...(firstDate && { dueDate: firstDate, repeat: "none", repeatEvery: 1 }),
            tags: tagsText
              .split(/[,،]/)
              .map((x) => x.trim())
              .filter(Boolean),
            subtasks: task.subtasks.filter((x) => x.title.trim()),
          },
          selected,
          !!initial,
          schedules,
        ),
      );
      onClose();
    } catch (e) {
      const reason = e instanceof Error ? e.message : "";
      const message = reason === "Workspace limit exceeded" ? "weeklyLimit"
        : reason === "Duplicate schedules" ? "duplicateSchedules" : "invalid";
      setError(t(message));
    }
  };
  return (
    <Modal
      title={t(initial ? "editTask" : "newTask")}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="button secondary" onClick={onClose}>
            {t("cancel")}
          </button>
          <button
            className="button primary"
            onClick={submit}
            disabled={weeklyMode && !dates?.length}
          >
            {t("save")}
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="editor-form"
      >
        <Field label={t("title")} required>
          <input
            autoFocus
            value={task.title}
            maxLength={500}
            onChange={(e) => update({ title: e.target.value })}
            aria-label={t("title")}
          />
        </Field>
        <div className="field">
          <span className="field-label">
            {t("whichProjects")} <span className="required">*</span>
          </span>
          <button
            type="button"
            className="project-select"
            aria-expanded={showProjects}
            onClick={() => setShowProjects(!showProjects)}
          >
            {selected
              .map((id) => {
                const p = projects.find((x) => x.id === id);
                return p ? `${p.emoji} ${p.name}` : "";
              })
              .join(" · ") || t("choose")}
            <span>⌄</span>
          </button>
          {showProjects && (
            <div className="project-options">
              {projects.map((p) => (
                <label key={p.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(p.id)}
                    onChange={(e) =>
                      setSelected((prev) =>
                        e.target.checked
                          ? [...prev, p.id]
                          : prev.filter((id) => id !== p.id),
                      )
                    }
                  />
                  <span className="project-option-icon" aria-hidden="true">{p.emoji}</span>
                  <span className="project-option-name" dir="auto">{p.name}</span>
                </label>
              ))}
            </div>
          )}
          <small>{t("independent")}</small>
        </div>
        <div className="optional-divider">
          <b>{t("optional")}</b>
          <small>{t("optionalHelp")}</small>
        </div>
        <div className="form-grid">
          <Field label={t("entryKind")}>
            <select
              value={task.kind}
              onChange={(e) => update({ kind: e.target.value as Task["kind"] })}
            >
              {(["task", "event", "appointment", "occasion"] as const).map(
                (k) => (
                  <option key={k} value={k}>
                    {t(k)}
                  </option>
                ),
              )}
            </select>
          </Field>
          <Field label={t("typePriority")}>
            <div className="row task-type-controls">
              <select
                value={task.type}
                onChange={(e) =>
                  update({ type: e.target.value as Task["type"] })
                }
              >
                {(["feature", "bug", "idea", "maintenance"] as const).map(
                  (k, i) => (
                    <option key={k} value={k}>
                      {["✨", "🐞", "💡", "🔧"][i]} {t(`${k}Option`)}
                    </option>
                  ),
                )}
              </select>
              <select
                value={task.priority}
                onChange={(e) =>
                  update({ priority: e.target.value as Task["priority"] })
                }
              >
                {(["high", "medium", "low"] as const).map((k, i) => (
                  <option key={k} value={k}>
                    {["🔴", "🟡", "🟢"][i]} {t(k)}
                  </option>
                ))}
              </select>
            </div>
          </Field>
        </div>
        {!initial && (
          <div className="task-schedule-mode">
            <Segments
              label={t("scheduleMode")}
              value={weeklyMode ? "weekly" : "manual"}
              onChange={(mode) => {
                setWeeklyMode(mode === "weekly");
                setError("");
              }}
              options={[
                { value: "manual", label: t("manualSchedule") },
                { value: "weekly", label: t("weeklySchedule") },
              ]}
            />
          </div>
        )}
        {weeklyMode ? (
          <div className="task-schedules">
            <WeeklyScheduleFields
              schedule={weekly}
              onChange={(patch) =>
                setWeekly((current) => ({ ...current, ...patch }))
              }
              dates={dates}
              settings={workspace.settings}
              t={t}
            >
              <TaskTimeFields
                schedule={task}
                onChange={update}
                startLabel={t("weeklyTime")}
                t={t}
              />
            </WeeklyScheduleFields>
          </div>
        ) : (
          <div className="task-schedules">
            <TaskScheduleFields
              schedule={task}
              onChange={update}
              settings={workspace.settings}
              t={t}
            />
            {extraSchedules.map((row) => (
              <div className="task-schedule-extra" key={row.id}>
                <TaskScheduleFields
                  schedule={row}
                  onChange={(patch) =>
                    setExtraSchedules((rows) =>
                      rows.map((item) =>
                        item.id === row.id ? { ...item, ...patch } : item,
                      ),
                    )
                  }
                  settings={workspace.settings}
                  t={t}
                />
                <IconButton
                  label={t("removeSchedule")}
                  onClick={() =>
                    setExtraSchedules((rows) =>
                      rows.filter((item) => item.id !== row.id),
                    )
                  }
                >
                  <Trash2 size={18} />
                </IconButton>
              </div>
            ))}
            {!initial && (
              <div className="task-schedule-actions">
                <button
                  type="button"
                  className="button secondary"
                  onClick={() =>
                    setExtraSchedules((rows) => [
                      ...rows,
                      {
                        id: uid(),
                        dueDate: "",
                        dueTime: "",
                        endTime: "",
                      },
                    ])
                  }
                >
                  <Plus size={16} /> {t("addSchedule")}
                </button>
                {extraSchedules.length > 0 && (
                  <small>{t("independentSchedule")}</small>
                )}
              </div>
            )}
          </div>
        )}
        {!weeklyMode && (
          <div className="form-grid">
            <Field label={t("repeat")}>
              <select
                value={task.repeat}
                onChange={(e) =>
                  update({ repeat: e.target.value as Task["repeat"] })
                }
              >
                {(["none", "daily", "weekly", "monthly", "yearly"] as const).map(
                  (k) => (
                    <option key={k} value={k}>
                      {t(k)}
                    </option>
                  ),
                )}
              </select>
            </Field>
            {task.repeat !== "none" && (
              <Field label={t("every")}>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={task.repeatEvery}
                  onChange={(e) =>
                    update({
                      repeatEvery: Math.min(
                        365,
                        Math.max(1, Number(e.target.value) || 1),
                      ),
                    })
                  }
                />
              </Field>
            )}
          </div>
        )}
        <Field label={t("remindMe")}>
          <select
            value={task.reminder ? "custom" : "default"}
            onChange={(e) =>
              update({
                reminder:
                  e.target.value === "custom"
                    ? structuredClone(workspace.settings.reminder)
                    : null,
              })
            }
          >
            <option value="default">{t("inheritReminder")}</option>
            <option value="custom">{t("customReminder")}</option>
          </select>
        </Field>
        {task.reminder && (
          <ReminderFields
            value={task.reminder}
            onChange={(reminder) => update({ reminder })}
            t={t}
          />
        )}
        <div className="field">
          <span className="field-label">{t("subtasks")}</span>
          <div className="subtask-editor">
            {task.subtasks.map((s, i) => (
              <div key={s.id} className="subtask-editor-item">
                <div className="row">
                  <CheckBox
                    checked={s.done}
                    label={s.title || t("subtasks")}
                    onChange={() =>
                      update({
                        subtasks: task.subtasks.map((x, j) =>
                          j === i ? { ...x, done: !x.done } : x,
                        ),
                      })
                    }
                  />
                  <input
                    value={s.title}
                    maxLength={500}
                    placeholder={t("title")}
                    onChange={(e) =>
                      update({
                        subtasks: task.subtasks.map((x, j) =>
                          j === i ? { ...x, title: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <DatePicker
                    value={s.dueDate}
                    onChange={(dueDate) =>
                      update({
                        subtasks: task.subtasks.map((x, j) =>
                          j === i ? { ...x, dueDate } : x,
                        ),
                      })
                    }
                    settings={workspace.settings}
                    t={t}
                  />
                  <IconButton
                    label={t("delete")}
                    onClick={() =>
                      update({
                        subtasks: task.subtasks.filter((_, j) => j !== i),
                      })
                    }
                  >
                    <Trash2 size={19} />
                  </IconButton>
                </div>
                <textarea
                  rows={1}
                  placeholder={t("notes")}
                  value={s.notes}
                  maxLength={50000}
                  onChange={(e) =>
                    update({
                      subtasks: task.subtasks.map((x, j) =>
                        j === i ? { ...x, notes: e.target.value } : x,
                      ),
                    })
                  }
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            className="quiet-button add-subtask"
            onClick={() =>
              update({
                subtasks: [
                  ...task.subtasks,
                  { id: uid(), title: "", done: false, dueDate: "", notes: "" },
                ],
              })
            }
          >
            <Plus size={18} />
            {t("addSubtask")}
          </button>
        </div>
        <Field label={t("notes")}>
          <textarea
            rows={4}
            value={task.notes}
            maxLength={50000}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </Field>
        <Field label={t("tags")}>
          <input
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
          />
        </Field>
        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
export function ProjectEditor({
  workspace,
  initial,
  onSave,
  onClose,
  t,
}: {
  workspace: Workspace;
  initial?: Project;
  onSave: (w: Workspace) => void;
  onClose: () => void;
  t: T;
}) {
  const [project, setProject] = useState<Project>(() =>
    structuredClone(initial || newProject("", workspace.projects.length)),
  );
  const [template, setTemplate] = useState("");
  const [error, setError] = useState("");
  const update = (patch: Partial<Project>) =>
    setProject((prev) => ({ ...prev, ...patch }));
  const save = () => {
    if (!project.name.trim()) {
      setError(t("invalid"));
      return;
    }
    const w = structuredClone(workspace);
    if (initial)
      w.projects = w.projects.map((p) => (p.id === project.id ? project : p));
    else if (template) {
      onSave(
        useTemplate(
          w,
          w.templates.find((x) => x.id === template)!,
          project.name,
        ),
      );
      onClose();
      return;
    } else w.projects.push(project);
    onSave(w);
    onClose();
  };
  return (
    <Modal
      title={t(initial ? "editProject" : "newProject")}
      onClose={onClose}
      footer={
        <>
          <button className="button secondary" onClick={onClose}>
            {t("cancel")}
          </button>
          <button className="button primary" onClick={save}>
            {t("save")}
          </button>
        </>
      }
    >
      <form
        className="editor-form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label={t("projectName")} required>
          <input
            autoFocus
            value={project.name}
            maxLength={200}
            onChange={(e) => update({ name: e.target.value })}
          />
        </Field>
        <Field label={t("description")}>
          <textarea
            value={project.description}
            maxLength={50000}
            rows={3}
            onChange={(e) => update({ description: e.target.value })}
          />
        </Field>
        <div className="form-grid">
          <Field label={t("emoji")}>
            <input
              value={project.emoji}
              maxLength={12}
              onChange={(e) => update({ emoji: e.target.value })}
            />
          </Field>
          <Field label={t("color")}>
            <input
              type="color"
              value={project.color}
              onChange={(e) => update({ color: e.target.value })}
            />
          </Field>
        </div>
        <div className="emoji-palette">
          {[
            "📁",
            "🌱",
            "💰",
            "🍲",
            "🌤️",
            "🗺️",
            "🖼️",
            "🚀",
            "📚",
            "🎯",
            "💼",
            "🏠",
            "❤️",
            "🎨",
            "💻",
            "🧠",
            "📌", "📋", "📝", "📅", "⏰", "🗂️", "📎", "🔖",
            "🏢", "👥", "🤝", "💬", "📣", "📞", "✉️", "📦",
            "🛠️", "⚙️", "🔧", "💡", "🔬", "🧪", "📊", "📈",
            "🔒", "🌐", "📡", "🖥️", "📱", "🎮", "🎬", "🎵",
            "📷", "🎧", "✏️", "🖌️", "🎓", "🏫", "🧩", "🏆",
            "🛒", "💳", "🧾", "🏦", "🚚", "🏭", "🔑", "🧹",
            "🍎", "☕", "🛍️", "🏃", "🏋️", "🧘", "🩺", "💊",
            "🌿", "🌻", "🐾", "🏔️", "✈️", "🚗", "🚆", "🎁",
            "🎉", "⭐", "🔥", "⚡", "💎", "✅", "🛡️", "🧭",
          ].map((e) => (
            <button
              type="button"
              key={e}
              className={project.emoji === e ? "selected" : ""}
              aria-pressed={project.emoji === e}
              onClick={() => update({ emoji: e })}
            >
              {e}
            </button>
          ))}
        </div>
        <Field label={t("status")}>
          <select
            value={project.status}
            onChange={(e) =>
              update({ status: e.target.value as Project["status"] })
            }
          >
            {(["active", "pending", "finished", "archived"] as const).map(
              (k) => (
                <option key={k} value={k}>
                  {t(k)}
                </option>
              ),
            )}
          </select>
        </Field>
        {project.status === "pending" && (
          <Field label={t("pendingReason")}>
            <input
              value={project.pendingReason}
              maxLength={50000}
              onChange={(e) => update({ pendingReason: e.target.value })}
            />
          </Field>
        )}
        {!initial && workspace.templates.length > 0 && (
          <Field label={t("fromTemplate")}>
            <select
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
            >
              <option value="">—</option>
              {workspace.templates.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {error && <p className="inline-error">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
