import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Sun,
  Moon,
  Settings as SettingsIcon,
  Plus,
  Pin,
  Pencil,
  Hourglass,
  Trash2,
  GripVertical,
  ArrowLeft,
  ArrowRight,
  Download,
  Copy,
  CalendarDays,
  BarChart3,
  LayoutGrid,
  List,
  Check,
  ChevronDown,
  Undo2,
  X,
  Bell,
  Play,
  Pause,
  RotateCcw,
  Archive,
  Flag,
  FolderOpen,
  Cloud,
  CloudOff,
  CheckCheck,
  Layers,
  ClipboardList,
  Clock,
  MoreHorizontal,
} from "lucide-react";
import * as D from "./domain";
import { translator, T } from "./i18n";
import {
  CheckBox,
  IconButton,
  Modal,
  Progress,
  Segments,
  Field,
  CalendarGrid,
  formatDay,
  calendarFor,
} from "./components";
import { ProjectEditor, TaskEditor } from "./editors";
import { SettingsPanel } from "./SettingsPanel";
import { ProfileAvatar } from "./Profile";
import { Profile } from "./profileStore";
import * as storage from "./storage";
import { useSync } from "./useSync";
type Dialog =
  | { type: "project"; project?: D.Project }
  | { type: "task"; task?: D.Task; project?: string; date?: string }
  | { type: "settings" }
  | { type: "bin" }
  | { type: "templates" }
  | { type: "search" }
  | { type: "templateName"; project: D.Project };
type View = "projects" | "tasks" | "calendar" | "statistics";
const typeIcon = { bug: "🐞", feature: "✨", idea: "💡", maintenance: "🔧" };
export default function App({ profile, onProfileChange }: {
  profile: Profile;
  onProfileChange: (profile: Profile) => void;
}) {
  const [w, setW] = useState<D.Workspace | null>(null);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<View>("projects");
  const [layout, setLayout] = useState("cards");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("order");
  const [taskSort, setTaskSort] = useState("date");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [taskFilter, setTaskFilter] = useState("all");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">(
    "saved",
  );
  const [saveError, setSaveError] = useState("");
  const [confirmState, setConfirm] = useState<{
    text: string;
    action: () => void;
  } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [calendarDay, setCalendarDay] = useState(D.dateKey());
  const [calendarCursor, setCalendarCursor] = useState(D.dateKey());
  const [query, setQuery] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [clock, setClock] = useState(new Date());
  const [focusSeconds, setFocusSeconds] = useState(25 * 60);
  const [focusing, setFocusing] = useState(false);
  const [showFocus, setShowFocus] = useState(false);
  const focusEnd = useRef<number | null>(null);
  const history = useRef<D.Workspace[]>([]);
  const stateRef = useRef(w);
  stateRef.current = w;
  const dragId = useRef("");
  const projectDragPointer = useRef<number | null>(null);
  const [projectDropTarget, setProjectDropTarget] = useState<string | null>(null);
  const saveCounter = useRef(0);
  const t = translator(w?.settings.language || "fa");
  const [welcomeBefore, welcomeAfter] = t("welcomeProfile").split("{name}");
  const fa = w?.settings.language !== "en";
  const toast = useCallback((message: string) => setNotice(message), []);
  const replace = useCallback((next: D.Workspace) => {
    setW((prev) => {
      if (prev) {
        history.current.push(structuredClone(prev));
        if (history.current.length > 30) history.current.shift();
      }
      return { ...next, updatedAt: new Date().toISOString() };
    });
  }, []);
  const mutate = (fn: (next: D.Workspace) => void) => {
    const next = structuredClone(stateRef.current!);
    fn(next);
    replace(next);
  };
  const confirm = (text: string, action: () => void) =>
    setConfirm({ text, action });
  const sync = useSync(w, replace, toast);
  const initialize = () => {
    setLoadError("");
    void storage
      .load()
      .then(setW)
      .catch((e) => setLoadError(String(e)));
  };
  useEffect(initialize, []);
  useEffect(() => {
    if (!w) return;
    const n = ++saveCounter.current;
    setSaveState("saving");
    void storage
      .persist(w)
      .then(() => {
        if (n === saveCounter.current) {
          setSaveState("saved");
          setSaveError("");
        }
      })
      .catch((e) => {
        setSaveState("error");
        setSaveError(String(e));
      });
  }, [w]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!w) return;
    document.documentElement.lang = w.settings.language;
    document.documentElement.dir = fa ? "rtl" : "ltr";
    localStorage.setItem("nikayar-language", w.settings.language);
    document.documentElement.style.setProperty(
      "--app-font",
      `'${fa ? w.settings.fontFa : w.settings.fontEn} Variable'`,
    );
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const theme = () =>
      (document.documentElement.dataset.theme =
        w.settings.theme === "system"
          ? media.matches
            ? "dark"
            : "light"
          : w.settings.theme);
    theme();
    media.addEventListener("change", theme);
    return () => media.removeEventListener("change", theme);
  }, [w?.settings, fa]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const input = (e.target as HTMLElement)?.closest("input,textarea,select");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDialog({ type: "search" });
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        setDialog({ type: "settings" });
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        newTask();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !input) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [w, projectId]);
  useEffect(() => {
    if (!focusing || !focusEnd.current) return;
    const timer = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((focusEnd.current! - Date.now()) / 1000),
      );
      setFocusSeconds(remaining);
      if (!remaining) {
        setFocusing(false);
        focusEnd.current = null;
        mutate((n) => (n.focusMinutes += 25));
        void storage.notify(
          t("brand"),
          t("focusDone"),
          w?.settings.reminder.sound,
        );
        toast(t("focusDone"));
      }
    }, 500);
    return () => clearInterval(timer);
  }, [focusing]);
  function undo() {
    const previous = history.current.pop();
    if (previous) {
      setW(previous);
      toast(t("undo"));
    }
  }
  function newTask(date?: string) {
    if (!stateRef.current) return;
    const ps = D.visibleProjects(stateRef.current);
    if (!ps.length) {
      if (date) {
        const p = D.newProject(fa ? "روزمره" : "Everyday");
        mutate((n) => n.projects.push(p));
        setDialog({ type: "task", project: p.id, date });
      } else setDialog({ type: "project" });
      return;
    }
    setDialog({ type: "task", project: projectId || ps[0].id, date });
  }
  function deleteProject(project: D.Project) {
    confirm(t("confirmDelete"), () => {
      mutate((n) => {
        n.projects.find((p) => p.id === project.id)!.deletedAt =
          new Date().toISOString();
      });
      if (projectId === project.id) setProjectId(null);
      toast(t("deleted"));
    });
  }
  function deleteTask(task: D.Task) {
    mutate((n) => {
      n.tasks.find((x) => x.id === task.id)!.deletedAt =
        new Date().toISOString();
    });
    toast(t("deleted"));
  }
  function toggleTask(task: D.Task) {
    replace(D.toggleTask(w!, task.id));
  }
  function reorderTask(id: string, target: string) {
    if (id === target || !id) return;
    mutate((n) => {
      const ordered = [...n.tasks].sort((a, b) => a.order - b.order);
      const source = ordered.findIndex((x) => x.id === id);
      const destination = ordered.findIndex((x) => x.id === target);
      if (source < 0 || destination < 0) return;
      const [item] = ordered.splice(source, 1);
      ordered.splice(destination, 0, item);
      ordered.forEach((x, i) => (x.order = i));
    });
  }
  if (!w)
    return (
      <main className="loading-screen">
        <div className="loading-mark">✓</div>
        <h1>{t("brand")}</h1>
        <p>{loadError || t("loading")}</p>
        {loadError && (
          <button className="button primary" onClick={initialize}>
            {t("retry")}
          </button>
        )}
      </main>
    );
  const s = w.settings;
  const today = D.dateKey(clock, s.timeZone);
  const tasks = D.activeTasks(w);
  const project = w.projects.find((p) => p.id === projectId && !p.deletedAt);
  const summary = D.progress(tasks);
  const outstanding = tasks.filter((x) => !x.done);
  const late = outstanding.filter((x) => x.dueDate && x.dueDate < today);
  const weekDone = tasks.filter(
    (x) => x.done && x.completedAt && x.completedAt >= D.addDays(today, -7),
  );
  const locale = fa ? "fa-IR" : "en-US";
  const listedProjects = w.projects.filter((p) => !p.deletedAt);
  const projects = listedProjects.filter((p) => filter === "all" || p.status === filter);
  const tasksByProject = new Map(projects.map((p) => [p.id, [] as D.Task[]]));
  for (const task of w.tasks) {
    if (!task.deletedAt) tasksByProject.get(task.projectId)?.push(task);
  }
  const projectProgress = new Map(
    projects.map((p) => [p.id, D.progress(tasksByProject.get(p.id)!).percent]),
  );
  projects.sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, locale);
    if (sort === "progress")
      return projectProgress.get(b.id)! - projectProgress.get(a.id)! ||
        a.order - b.order;
    return a.order - b.order;
  });
  const movableProjects = projects.filter((p) => !p.pinned);

  function projectAtPoint(x: number, y: number) {
    return document.elementFromPoint(x, y)
      ?.closest<HTMLElement>(".project-card[data-project-id]")?.dataset.projectId;
  }
  function clearProjectDrag(pointerId: number) {
    if (projectDragPointer.current !== pointerId) return;
    projectDragPointer.current = null;
    setProjectDropTarget(null);
  }
  function reorderProjects(id: string, target: string) {
    if (sort !== "order" || id === target) return;
    const source = movableProjects.findIndex((p) => p.id === id);
    const destination = movableProjects.findIndex((p) => p.id === target);
    if (source < 0 || destination < 0) return;
    const moved = [...movableProjects];
    const [item] = moved.splice(source, 1);
    moved.splice(destination, 0, item);
    const slots = new Set(moved.map((p) => p.id));
    mutate((n) => {
      let next = 0;
      const order = new Map(
        [...n.projects].sort((a, b) => a.order - b.order).map((p, index) => [
          slots.has(p.id) ? moved[next++].id : p.id,
          index,
        ]),
      );
      n.projects.forEach((p) => (p.order = order.get(p.id)!));
    });
  }
  const num = (n: number) => n.toLocaleString(locale);
  const orderTasks = (list: D.Task[]) =>
    [...list].sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (taskSort === "name"
          ? a.title.localeCompare(b.title)
          : taskSort === "priority"
            ? ["high", "medium", "low"].indexOf(a.priority) -
              ["high", "medium", "low"].indexOf(b.priority)
            : taskSort === "order"
              ? a.order - b.order
              : (a.dueDate || "9999").localeCompare(b.dueDate || "9999") ||
                ["high", "medium", "low"].indexOf(a.priority) -
                  ["high", "medium", "low"].indexOf(b.priority)),
    );
  const openProject = (id: string) => {
    setProjectId(id);
    setView("projects");
    setSelected(new Set());
    setSelecting(false);
    setTaskFilter("all");
  };
  const go = (next: View) => {
    setView(next);
    setProjectId(null);
    setSelected(new Set());
    setSelecting(false);
  };
  async function exportMd(p: D.Project) {
    if (
      await storage.exportFile(
        D.markdown(w!, p),
        p.name.replace(/[<>:"/\\|?*]/g, "_") + ".md",
        "md",
      )
    )
      toast(t("exported"));
  }
  async function exportCsv() {
    const cell = (v: string) =>
      '"' + (v.match(/^[=+@-]/) ? "'" : "") + v.replace(/"/g, '""') + '"';
    const lines = [
      [
        "Project",
        "Task",
        "Status",
        "Priority",
        "Kind",
        "Due date",
        "Time",
        "Notes",
      ]
        .map(cell)
        .join(","),
      ...tasks.map((task) =>
        [
          w!.projects.find((p) => p.id === task.projectId)?.name || "",
          task.title,
          task.done ? "Done" : "Pending",
          task.priority,
          task.kind,
          task.dueDate,
          task.dueTime,
          task.notes,
        ]
          .map(cell)
          .join(","),
      ),
    ];
    if (
      await storage.exportFile(
        "\ufeff" + lines.join("\r\n"),
        "nikayar-tasks.csv",
        "csv",
      )
    )
      toast(t("exported"));
  }
  function taskRow(task: D.Task, showProject = false) {
    const p = w!.projects.find((x) => x.id === task.projectId)!;
    return (
      <div
        key={task.id}
        className={"task-row-wrap " + (task.done ? "is-done" : "")}
        draggable={!selecting}
        onDragStart={() => (dragId.current = task.id)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => reorderTask(dragId.current, task.id)}
      >
        <div className="task-row">
          {selecting ? (
            <input
              type="checkbox"
              aria-label={t("select") + " " + task.title}
              checked={selected.has(task.id)}
              onChange={(e) => {
                const next = new Set(selected);
                e.target.checked ? next.add(task.id) : next.delete(task.id);
                setSelected(next);
              }}
            />
          ) : (
            <GripVertical className="drag-handle" size={17} />
          )}
          <CheckBox
            checked={task.done}
            label={t("markDone") + " " + task.title}
            priority={task.priority}
            onChange={() => toggleTask(task)}
          />
          <IconButton
            label={t("editTask")}
            className="task-edit"
            onClick={() => setDialog({ type: "task", task })}
          >
            <Pencil size={18} />
          </IconButton>
          <button
            className="task-title"
            onClick={() => setDialog({ type: "task", task })}
          >
            <span>{task.title}</span>
            {task.notes && <small>{task.notes.slice(0, 90)}</small>}
          </button>
          <div className="task-badges">
            {task.subtasks.length > 0 && (
              <span className="badge subcount">
                {num(task.subtasks.filter((x) => x.done).length)}/
                {num(task.subtasks.length)}
              </span>
            )}
            {!task.done && task.repeat !== "none" && (
              <span className="repeat-badge" title={t(task.repeat)}>
                <RotateCcw size={14} />
              </span>
            )}
            {task.kind !== "task" && (
              <span className="badge kind">{t(task.kind)}</span>
            )}
            <span className={"badge type " + task.type}>
              {typeIcon[task.type]} {t(task.type)}
            </span>
            {task.dueDate && (
              <span
                className={
                  "badge date " +
                  (!task.done && task.dueDate < today
                    ? "overdue"
                    : task.dueDate === today
                      ? "due-today"
                      : "")
                }
              >
                {formatDay(task.dueDate, s)}
                {task.dueTime && " · " + task.dueTime}
              </span>
            )}
            {showProject && (
              <button
                className="badge project-badge"
                onClick={() => openProject(p.id)}
              >
                {p.emoji} {p.name}
              </button>
            )}
            {!showProject && (
              <span className={"badge priority " + task.priority}>
                {t(task.priority)}
              </span>
            )}
          </div>
          <IconButton
            label={t("delete")}
            className="delete-task"
            onClick={() => deleteTask(task)}
          >
            <Trash2 size={18} />
          </IconButton>
        </div>
        {task.subtasks.length > 0 && !showProject && (
          <div className="subtasks-list">
            {task.subtasks.map((sub) => (
              <div
                key={sub.id}
                className={"subtask-row " + (sub.done ? "is-done" : "")}
              >
                <GripVertical size={15} className="drag-handle" />
                <CheckBox
                  checked={sub.done}
                  priority="low"
                  label={sub.title}
                  onChange={() =>
                    mutate((n) => {
                      const found = n.tasks
                        .find((x) => x.id === task.id)!
                        .subtasks.find((x) => x.id === sub.id)!;
                      found.done = !found.done;
                      if (found.done) D.finishProjectIfComplete(n, task.projectId);
                    })
                  }
                />
                <span>{sub.title}</span>
                {sub.notes && <small>{sub.notes}</small>}
                {sub.dueDate && <small>{formatDay(sub.dueDate, s)}</small>}
                <IconButton
                  label={t("editTask")}
                  onClick={() => setDialog({ type: "task", task })}
                >
                  <Pencil size={16} />
                </IconButton>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }
  function projectCard(p: D.Project) {
    const pt = tasksByProject.get(p.id)!;
    const canMove = sort === "order" && !p.pinned;
    const pendingTasks = p.status === "archived" ? [] : orderTasks(pt.filter((x) => !x.done));
    const lateCount = pendingTasks.filter(
      (x) => x.dueDate && x.dueDate < today,
    ).length;
    return (
      <article
        key={p.id}
        className={
          "project-card " +
          (p.status === "pending" ? "is-pending " : "") +
          (projectDropTarget === p.id ? "project-drop-target" : "")
        }
        data-project-id={p.id}
        style={{ "--project-color": p.color } as React.CSSProperties}
      >
        <div className="project-card-header">
          <button
            type="button"
            className="drag-handle project-drag-handle"
            aria-label={t("reorder") + " " + p.name}
            title={t("reorder")}
            disabled={!canMove}
            onPointerDown={(e) => {
              if (!canMove || !e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              projectDragPointer.current = e.pointerId;
            }}
            onPointerMove={(e) => {
              if (projectDragPointer.current !== e.pointerId) return;
              const target = projectAtPoint(e.clientX, e.clientY);
              setProjectDropTarget(
                target && target !== p.id && movableProjects.some((item) => item.id === target)
                  ? target
                  : null,
              );
            }}
            onPointerUp={(e) => {
              if (projectDragPointer.current !== e.pointerId) return;
              clearProjectDrag(e.pointerId);
              const target = projectAtPoint(e.clientX, e.clientY);
              if (target) reorderProjects(p.id, target);
            }}
            onPointerCancel={(e) => clearProjectDrag(e.pointerId)}
            onLostPointerCapture={(e) => clearProjectDrag(e.pointerId)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
              e.preventDefault();
              const index = movableProjects.findIndex((item) => item.id === p.id);
              const target = movableProjects[index + (e.key === "ArrowUp" ? -1 : 1)];
              if (target) reorderProjects(p.id, target.id);
            }}
          >
            <GripVertical size={18} />
          </button>
          <span className="project-emoji">{p.emoji}</span>
          <div className="project-heading">
            <button onClick={() => openProject(p.id)}>{p.name}</button>
            <p title={p.description}>{p.description}</p>
          </div>
          <div className="project-actions">
            <IconButton
              label={t(p.pinned ? "unpin" : "pin")}
              className={p.pinned ? "pinned" : ""}
              aria-pressed={p.pinned}
              onClick={() =>
                mutate((n) => {
                  n.projects.find((x) => x.id === p.id)!.pinned = !p.pinned;
                })
              }
            >
              <Pin size={19} />
            </IconButton>
            <IconButton
              label={t("editProject")}
              onClick={() => setDialog({ type: "project", project: p })}
            >
              <Pencil size={19} />
            </IconButton>
            <IconButton
              label={t("archive")}
              onClick={() =>
                mutate((n) => {
                  n.projects.find((x) => x.id === p.id)!.status = "archived";
                })
              }
            >
              <Hourglass size={19} />
            </IconButton>
            <IconButton label={t("delete")} onClick={() => deleteProject(p)}>
              <Trash2 size={19} />
            </IconButton>
          </div>
        </div>
        <div className="project-progress">
          <Progress percent={projectProgress.get(p.id)!} />
        </div>
        <div className="project-meta">
          <span className="mono">
            {num(pt.filter((x) => x.done).length)} / {num(pt.length)}{" "}
            {t("done")}
          </span>
          <select
            className={"status-select " + p.status}
            value={p.status}
            aria-label={t("status") + " " + p.name}
            onChange={(e) =>
              mutate((n) => {
                n.projects.find((x) => x.id === p.id)!.status = e.target
                  .value as D.Project["status"];
              })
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
          {lateCount > 0 && (
            <span className="badge overdue">
              {num(lateCount)} {t("late")}
            </span>
          )}
          <div className="type-counts">
            {(["bug", "feature", "idea"] as const).map((type) => {
              const count = pendingTasks.filter((x) => x.type === type).length;
              return count ? (
                <span key={type}>
                  {typeIcon[type]} {num(count)}
                </span>
              ) : null;
            })}
          </div>
        </div>
        {layout === "cards" ? (
          <>
            {pendingTasks.length > 0 && (
              <div className="project-preview">
                {pendingTasks.slice(0, 3).map((task) => (
                  <div className="preview-task" key={task.id}>
                    <CheckBox
                      checked={false}
                      label={t("markDone") + " " + task.title}
                      priority={task.priority}
                      onChange={() => toggleTask(task)}
                    />
                    <button onClick={() => setDialog({ type: "task", task })}>
                      {task.title}
                    </button>
                    {task.dueDate && (
                      <time
                        className={
                          task.dueDate < today
                            ? "overdue"
                            : task.dueDate === today
                              ? "due-today"
                              : ""
                        }
                      >
                        {formatDay(task.dueDate, s)}
                      </time>
                    )}
                  </div>
                ))}
              </div>
            )}
            <button className="open-project" onClick={() => openProject(p.id)}>
              {t("open")}
            </button>
          </>
        ) : (
          <div className="list-extra">
            <span>
              {p.status === "pending" ? (
                <>
                  <b>{t("pendingReason")}</b> {p.pendingReason}
                </>
              ) : (
                p.description
              )}
            </span>
            <button className="quiet-button" onClick={() => openProject(p.id)}>
              {t("open")}
              {fa ? <ArrowLeft size={17} /> : <ArrowRight size={17} />}
            </button>
          </div>
        )}
      </article>
    );
  }
  const calendarCounts: Record<
    string,
    { total: number; done: number; colors: string[] }
  > = {};
  for (const task of tasks) {
    if (!task.dueDate) continue;
    const item =
      calendarCounts[task.dueDate] ||
      (calendarCounts[task.dueDate] = { total: 0, done: 0, colors: [] });
    item.total++;
    if (task.done) item.done++;
    item.colors.push(
      w.projects.find((p) => p.id === task.projectId)?.color || "#6258e8",
    );
  }
  const searched = query.trim().toLocaleLowerCase();
  const searchTasks = tasks.filter((task) =>
    (task.title + " " + task.notes + " " + task.tags.join(" "))
      .toLocaleLowerCase()
      .includes(searched),
  );
  const searchProjects = w.projects.filter(
    (p) =>
      !p.deletedAt &&
      (p.name + " " + p.description).toLocaleLowerCase().includes(searched),
  );
  const deletedProjects = w.projects.filter((p) => p.deletedAt);
  const deletedTasks = w.tasks.filter(
    (task) =>
      task.deletedAt &&
      !w.projects.find((p) => p.id === task.projectId)?.deletedAt,
  );
  const visibleTaskList = orderTasks(
    (project ? D.activeTasks(w, project.id) : tasks).filter((task) =>
      taskFilter === "all" || taskFilter === "done"
        ? taskFilter === "all" || task.done
        : taskFilter === "pending"
          ? !task.done
          : !task.done && !!task.dueDate && task.dueDate < today,
    ),
  );
  return (
    <>
      <div className="app-shell">
        <header className="app-header">
          <div className="brand-block">
            <h1>{project ? project.name : t("brand")}</h1>
            <div className="global-summary">
              <div className="mini-progress">
                <span style={{ width: `${summary.percent}%` }} />
              </div>
              <strong>{num(summary.percent)}%</strong>
              <span>
                {num(listedProjects.length)} {t("projects")} ·{" "}
                {num(outstanding.length)} {t("todo")} · {num(late.length)}{" "}
                {t("late")} · {num(weekDone.length)} {t("weekDone")}
              </span>
            </div>
          </div>
          <div className="header-actions">
            {(profile.name || profile.photo) && (
              <div className="header-profile">
                {profile.name && (
                  <span className="profile-welcome" title={`${welcomeBefore}${profile.name}${welcomeAfter}`}>
                    {welcomeBefore}<bdi>{profile.name}</bdi>{welcomeAfter}
                  </span>
                )}
                <ProfileAvatar photo={profile.photo} />
              </div>
            )}
            <IconButton
              label={t("searchTitle")}
              className="round search-button"
              onClick={() => setDialog({ type: "search" })}
            >
              <Search size={25} />
            </IconButton>
            <div className="header-pair">
              <IconButton
                label={t(s.theme === "dark" ? "light" : "dark")}
                onClick={() =>
                  mutate(
                    (n) =>
                      (n.settings.theme =
                        s.theme === "dark" ? "light" : "dark"),
                  )
                }
              >
                {s.theme === "light" ? <Moon size={24} /> : <Sun size={24} />}
              </IconButton>
              <IconButton
                label={t("settings")}
                onClick={() => setDialog({ type: "settings" })}
              >
                <SettingsIcon size={25} />
              </IconButton>
            </div>
            <div className="add-dropdown">
              <IconButton
                label={
                  view === "calendar"
                    ? t("addEntry")
                    : project
                      ? t("newTask")
                      : t("add")
                }
                className="round primary-add"
                onClick={() =>
                  view === "calendar"
                    ? newTask(calendarDay)
                    : project || view === "tasks"
                      ? newTask()
                      : setDialog({ type: "project" })
                }
              >
                <Plus size={30} />
              </IconButton>
            </div>
          </div>
        </header>
        <nav className="main-toolbar">
          <Segments
            label={t("view")}
            value={view}
            onChange={(v) => go(v as View)}
            options={[
              { value: "projects", label: t("projects") },
              { value: "tasks", label: t("allTasks") },
              { value: "calendar", label: t("calendar") },
              { value: "statistics", label: t("statistics") },
            ]}
          />
          {view === "projects" && !project && (
            <>
              <Segments
                value={layout}
                onChange={setLayout}
                options={[
                  { value: "cards", label: t("cards") },
                  { value: "list", label: t("list") },
                ]}
              />
              <select
                aria-label={t("filter")}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">{t("allProjects")}</option>
                {(["active", "pending", "finished", "archived"] as const).map(
                  (k) => (
                    <option key={k} value={k}>
                      {t(k)} (
                      {num(
                        w.projects.filter((p) => !p.deletedAt && p.status === k)
                          .length,
                      )}
                      )
                    </option>
                  ),
                )}
              </select>
              <select
                aria-label={t("sort")}
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                {(["order", "name", "progress"] as const).map((k) => (
                  <option key={k} value={k}>
                    {t(k === "order" ? "myOrder" : k)}
                  </option>
                ))}
              </select>
            </>
          )}
          <div className="toolbar-spacer" />
          <button
            className="focus-chip"
            onClick={() => setShowFocus(!showFocus)}
          >
            <Clock size={16} />
            {focusing
              ? `${Math.floor(focusSeconds / 60)}:${String(focusSeconds % 60).padStart(2, "0")}`
              : t("focus")}
          </button>
        </nav>
        <main className={"main-content " + view}>
          {saveState === "error" && (
            <div className="save-error" role="alert">
              <p>{t("saveFailure")}</p>
              <small>{saveError}</small>
              <button
                onClick={() =>
                  void storage.exportFile(
                    JSON.stringify(w, null, 2),
                    "nikayar-emergency-backup.json",
                  )
                }
              >
                {t("exportBackup")}
              </button>
              <button onClick={() => replace(w)}>{t("retry")}</button>
            </div>
          )}
          {view === "projects" &&
            !project &&
            (projects.length ? (
              <div className={"projects-" + layout}>
                {projects.map(projectCard)}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-icon">
                  <Layers size={44} />
                </div>
                <h2>{t("noProjects")}</h2>
                <p>{t("noProjectsHelp")}</p>
                <button
                  className="button primary"
                  onClick={() => setDialog({ type: "project" })}
                >
                  <Plus size={19} />
                  {t("newProject")}
                </button>
                {!w.projects.length && (
                  <button
                    className="quiet-button"
                    onClick={() => replace(D.demo(s.language))}
                  >
                    {t("demo")}
                  </button>
                )}
              </div>
            ))}
          {view === "projects" && project && (
            <section className="project-detail">
              <Progress
                percent={D.progress(D.activeTasks(w, project.id)).percent}
              />
              <div className="detail-actions">
                <button
                  className="button secondary back-button"
                  onClick={() => setProjectId(null)}
                >
                  {fa ? <ArrowRight size={21} /> : <ArrowLeft size={21} />}{" "}
                  {t("back")}
                </button>
                <button
                  className="button secondary"
                  onClick={() => void exportMd(project)}
                >
                  <Download size={18} />
                  {t("exportMarkdown")}
                </button>
                <button
                  className="button secondary"
                  onClick={() => {
                    setTemplateName(project.name);
                    setDialog({ type: "templateName", project });
                  }}
                >
                  <Copy size={18} />
                  {t("saveTemplate")}
                </button>
                <button className="button primary" onClick={() => newTask()}>
                  <Plus size={18} />
                  {t("newTask")}
                </button>
              </div>
              <div className="detail-heading">
                <span>{project.emoji}</span>
                <div>
                  <h2>{project.name}</h2>
                  <p>{project.description}</p>
                </div>
                <IconButton
                  label={t("editProject")}
                  onClick={() => setDialog({ type: "project", project })}
                >
                  <Pencil />
                </IconButton>
              </div>
              <div className="task-toolbar">
                <Segments
                  value={taskFilter}
                  onChange={setTaskFilter}
                  options={[
                    { value: "all", label: t("all") },
                    { value: "pending", label: t("outstanding") },
                    { value: "late", label: t("late") },
                    { value: "done", label: t("done") },
                  ]}
                />
                <div className="toolbar-spacer" />
                <button
                  className={"quiet-button " + (selecting ? "active" : "")}
                  onClick={() => {
                    setSelecting(!selecting);
                    setSelected(new Set());
                  }}
                >
                  {t("select")}
                </button>
                <select
                  value={taskSort}
                  onChange={(e) => setTaskSort(e.target.value)}
                >
                  {(["date", "priority", "name", "order"] as const).map((k) => (
                    <option key={k} value={k}>
                      {t(
                        k === "date"
                          ? "dueDate"
                          : k === "order"
                            ? "myOrder"
                            : k,
                      )}
                    </option>
                  ))}
                </select>
              </div>
              {selecting && selected.size > 0 && (
                <div className="bulk-toolbar">
                  <span>
                    {num(selected.size)} {t("selected")}
                  </span>
                  <button
                    className="quiet-button"
                    onClick={() => {
                      replace(
                        [...selected].reduce(
                          (next, id) =>
                            next.tasks.find((task) => task.id === id)?.done
                              ? next
                              : D.toggleTask(next, id),
                          w,
                        ),
                      );
                      setSelected(new Set());
                    }}
                  >
                    <CheckCheck size={18} />
                    {t("markDone")}
                  </button>
                  <select
                    aria-label={t("move")}
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      mutate((n) =>
                        n.tasks.forEach((task) => {
                          if (selected.has(task.id))
                            task.projectId = e.target.value;
                        }),
                      );
                      setSelected(new Set());
                    }}
                  >
                    <option value="">{t("move")}</option>
                    {D.visibleProjects(w).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.emoji} {p.name}
                      </option>
                    ))}
                  </select>
                  <IconButton
                    label={t("bulkDelete")}
                    onClick={() => {
                      mutate((n) =>
                        n.tasks.forEach((task) => {
                          if (selected.has(task.id))
                            task.deletedAt = new Date().toISOString();
                        }),
                      );
                      setSelected(new Set());
                    }}
                  >
                    <Trash2 size={19} />
                  </IconButton>
                </div>
              )}
              <div className="task-list">
                {visibleTaskList.length ? (
                  visibleTaskList.map((task) => taskRow(task))
                ) : (
                  <div className="empty-inline">
                    <CheckCheck size={30} />
                    <p>{t("noTasks")}</p>
                    <small>{t("noTasksHelp")}</small>
                  </div>
                )}
              </div>
            </section>
          )}
          {view === "tasks" && (
            <section className="all-tasks-view">
              <div className="page-heading">
                <div>
                  <h2>{t("allTasks")}</h2>
                  <p>
                    {num(outstanding.length)} {t("todo")} ·{" "}
                    {num(weekDone.length)} {t("weekDone")}
                  </p>
                </div>
                <div className="row">
                  <button
                    className="button secondary"
                    onClick={() => void exportCsv()}
                  >
                    <Download size={17} />
                    {t("exportCsv")}
                  </button>
                  <button className="button primary" onClick={() => newTask()}>
                    <Plus size={18} />
                    {t("newTask")}
                  </button>
                </div>
              </div>
              {(["late", "today", "week", "later", "undated"] as const).map(
                (group) => {
                  const list = orderTasks(
                    outstanding.filter(
                      (task) => D.dueGroup(task, today) === group,
                    ),
                  );
                  return list.length ? (
                    <section className={"due-section " + group} key={group}>
                      <div className="due-heading">
                        <h3>{t(group)}</h3>
                        <span className="count">{num(list.length)}</span>
                        <p>{t((group + "Help") as Parameters<T>[0])}</p>
                      </div>
                      <div className="task-list">
                        {list.map((task) => taskRow(task, true))}
                      </div>
                    </section>
                  ) : null;
                },
              )}
              {!outstanding.length && (
                <div className="empty-state">
                  <CheckCheck size={44} />
                  <h2>{t("caughtUp")}</h2>
                </div>
              )}
            </section>
          )}
          {view === "calendar" && (
            <section className="calendar-page">
              <div className="page-heading">
                <div>
                  <h2>{t("calendar")}</h2>
                  <p>{formatDay(today, s, true)}</p>
                </div>
                <button
                  className="button primary"
                  onClick={() => newTask(calendarDay)}
                >
                  <Plus size={19} />
                  {t("addEntry")}
                </button>
              </div>
              <div className="calendar-layout">
                <div className="calendar-panel">
                  <CalendarGrid
                    cursor={calendarCursor}
                    onCursor={setCalendarCursor}
                    selected={calendarDay}
                    onSelect={(day) => setCalendarDay(day)}
                    settings={s}
                    t={t}
                    counts={calendarCounts}
                  />
                </div>
                <aside className="day-panel">
                  <div className="day-panel-heading">
                    <span className="eyebrow">{t("dayPlan")}</span>
                    <h3>{formatDay(calendarDay, s, true)}</h3>
                    <button
                      className="quiet-button"
                      onClick={() => newTask(calendarDay)}
                    >
                      <Plus size={18} />
                      {t("addEntry")}
                    </button>
                  </div>
                  {tasks
                    .filter((task) => task.dueDate === calendarDay)
                    .sort((a, b) => a.dueTime.localeCompare(b.dueTime))
                    .map((task) => (
                      <div
                        className={"day-entry " + (task.done ? "is-done" : "")}
                        key={task.id}
                        style={
                          {
                            "--project-color": w.projects.find(
                              (p) => p.id === task.projectId,
                            )?.color,
                          } as React.CSSProperties
                        }
                      >
                        <div className="row">
                          <CheckBox
                            checked={task.done}
                            label={task.title}
                            priority={task.priority}
                            onChange={() => toggleTask(task)}
                          />
                          <button
                            onClick={() => setDialog({ type: "task", task })}
                          >
                            {task.title}
                          </button>
                          <IconButton
                            label={t("editTask")}
                            onClick={() => setDialog({ type: "task", task })}
                          >
                            <Pencil size={16} />
                          </IconButton>
                        </div>
                        <div className="day-entry-meta">
                          <span>
                            {task.dueTime || "09:00"}
                            {task.endTime ? " – " + task.endTime : ""}
                          </span>
                          <span>{t(task.kind)}</span>
                          {(task.reminder || s.reminder).enabled && (
                            <Bell size={13} />
                          )}
                        </div>
                        <small>
                          {
                            w.projects.find((p) => p.id === task.projectId)
                              ?.name
                          }
                        </small>
                        {task.notes && <p>{task.notes}</p>}
                      </div>
                    ))}
                  {!tasks.some((task) => task.dueDate === calendarDay) && (
                    <div className="empty-inline">
                      <CalendarDays size={33} />
                      <p>{t("noEntries")}</p>
                    </div>
                  )}
                </aside>
              </div>
            </section>
          )}
          {view === "statistics" && (
            <section className="insights">
              <div className="page-heading">
                <div>
                  <h2>{t("statistics")}</h2>
                  <p>{formatDay(today, s, true)}</p>
                </div>
                <button
                  className="button secondary"
                  onClick={() => void exportCsv()}
                >
                  <Download size={17} />
                  {t("exportCsv")}
                </button>
              </div>
              <div className="stat-grid">
                {[
                  [t("total"), tasks.length, ClipboardList],
                  [t("completion"), num(summary.percent) + "%", CheckCheck],
                  [t("late"), late.length, Flag],
                  [
                    t("focusTotal"),
                    num(w.focusMinutes) + " " + t("minutes"),
                    Clock,
                  ],
                ].map(([label, value, Icon], i) => {
                  const I = Icon as typeof Clock;
                  return (
                    <div className={"stat-card stat-" + i} key={String(label)}>
                      <I size={24} />
                      <strong>
                        {typeof value === "number" ? num(value) : String(value)}
                      </strong>
                      <span>{String(label)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="insights-grid">
                <div className="settings-group">
                  <h3>{t("activity")}</h3>
                  {D.visibleProjects(w).map((p) => (
                    <div className="insight-project" key={p.id}>
                      <button onClick={() => openProject(p.id)}>
                        {p.emoji} {p.name}
                      </button>
                      <Progress
                        percent={D.progress(D.activeTasks(w, p.id)).percent}
                      />
                    </div>
                  ))}
                </div>
                <div className="settings-group">
                  <h3>{t("recent")}</h3>
                  {tasks
                    .filter((task) => task.done)
                    .sort((a, b) =>
                      (b.completedAt || "").localeCompare(a.completedAt || ""),
                    )
                    .slice(0, 7)
                    .map((task) => (
                      <div className="recent-task" key={task.id}>
                        <Check size={17} />
                        <span>{task.title}</span>
                        <small>
                          {task.completedAt
                            ? formatDay(
                                D.dateKey(
                                  new Date(task.completedAt),
                                  s.timeZone,
                                ),
                                s,
                              )
                            : ""}
                        </small>
                      </div>
                    ))}
                </div>
              </div>
            </section>
          )}
        </main>
        <footer className="status-bar">
          <div>
            {s.showUsage && (
              <>
                <span>{t("appVersion")}</span>
                <span className={"save-status " + saveState}>
                  {t(
                    saveState === "saved"
                      ? "savedLocal"
                      : saveState === "saving"
                        ? "unsaved"
                        : "error",
                  )}
                </span>
                <span className="footer-time">
                  {new Intl.DateTimeFormat(locale, {
                    timeZone: s.timeZone,
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(clock)}{" "}
                  · {s.timeZone}
                </span>
              </>
            )}
          </div>
          <div className="footer-author">
            <button onClick={() => setDialog({ type: "settings" })}>
              {t("author")}
            </button>
            <span dir="ltr">mehdi-karami.ir</span>
            <button
              className="sync-status"
              onClick={() => setDialog({ type: "settings" })}
            >
              {sync.account ? <Cloud size={15} /> : <CloudOff size={15} />}{" "}
              {t(sync.busy ? "syncing" : sync.account ? "synced" : "offline")}
            </button>
          </div>
        </footer>
      </div>
      {showFocus && (
        <div className="focus-panel">
          <div className="row">
            <h3>{t("focus")}</h3>
            <IconButton label={t("cancel")} onClick={() => setShowFocus(false)}>
              <X size={18} />
            </IconButton>
          </div>
          <strong className="timer-digits">
            {String(Math.floor(focusSeconds / 60)).padStart(2, "0")}:
            {String(focusSeconds % 60).padStart(2, "0")}
          </strong>
          <div className="row">
            <button
              className="button primary"
              onClick={() => {
                if (focusing) {
                  focusEnd.current = null;
                  setFocusing(false);
                } else {
                  focusEnd.current = Date.now() + focusSeconds * 1000;
                  setFocusing(true);
                }
              }}
            >
              {focusing ? <Pause size={18} /> : <Play size={18} />}{" "}
              {t(focusing ? "pause" : "start")}
            </button>
            <IconButton
              label={t("reset")}
              onClick={() => {
                setFocusing(false);
                focusEnd.current = null;
                setFocusSeconds(1500);
              }}
            >
              <RotateCcw />
            </IconButton>
          </div>
        </div>
      )}
      {dialog?.type === "project" && (
        <ProjectEditor
          workspace={w}
          initial={dialog.project}
          onSave={replace}
          onClose={() => setDialog(null)}
          t={t}
        />
      )}
      {dialog?.type === "task" && (
        <TaskEditor
          workspace={w}
          initial={dialog.task}
          initialProject={dialog.project}
          date={dialog.date}
          onSave={replace}
          onClose={() => setDialog(null)}
          t={t}
        />
      )}
      {dialog?.type === "settings" && (
        <SettingsPanel
          workspace={w}
          profile={profile}
          onProfileChange={onProfileChange}
          update={replace}
          onClose={() => setDialog(null)}
          t={t}
          toast={toast}
          onBin={() => setDialog({ type: "bin" })}
          onTemplates={() => setDialog({ type: "templates" })}
          confirm={confirm}
          sync={sync}
        />
      )}
      {dialog?.type === "search" && (
        <Modal
          title={t("searchTitle")}
          onClose={() => {
            setDialog(null);
            setQuery("");
          }}
          wide
        >
          <div className="search-input">
            <Search size={22} />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
            />
          </div>
          <div className="search-results">
            {searchProjects.slice(0, 6).map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  openProject(p.id);
                  setDialog(null);
                  setQuery("");
                }}
              >
                <span className="result-icon">{p.emoji}</span>
                <span>
                  {p.name}
                  <small>
                    {t("project")} · {p.description}
                  </small>
                </span>
              </button>
            ))}
            {searchTasks.slice(0, 30).map((task) => (
              <button
                key={task.id}
                onClick={() => setDialog({ type: "task", task })}
              >
                <span className="result-icon">
                  {task.done ? "✅" : typeIcon[task.type]}
                </span>
                <span>
                  {task.title}
                  <small>
                    {w.projects.find((p) => p.id === task.projectId)?.name} ·{" "}
                    {task.dueDate && formatDay(task.dueDate, s)}
                  </small>
                </span>
              </button>
            ))}
            {!searchProjects.length && !searchTasks.length && (
              <p className="empty-inline">{t("noMatches")}</p>
            )}
          </div>
        </Modal>
      )}
      {dialog?.type === "templateName" && (
        <Modal
          title={t("saveTemplate")}
          onClose={() => setDialog(null)}
          footer={
            <button
              className="button primary"
              disabled={!templateName.trim()}
              onClick={() => {
                replace(D.saveTemplate(w, dialog.project, templateName.trim()));
                toast(t("templateSaved"));
                setDialog(null);
              }}
            >
              {t("save")}
            </button>
          }
        >
          <Field label={t("templateName")}>
            <input
              autoFocus
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
            />
          </Field>
        </Modal>
      )}
      {dialog?.type === "templates" && (
        <Modal title={t("templates")} onClose={() => setDialog(null)}>
          {w.templates.length ? (
            w.templates.map((template) => (
              <div className="template-row" key={template.id}>
                <span className="result-icon">{template.emoji}</span>
                <div>
                  <b>{template.name}</b>
                  <small>
                    {num(template.tasks.length)} {t("task")}
                  </small>
                </div>
                <button
                  className="button secondary"
                  onClick={() => {
                    replace(D.useTemplate(w, template, template.name));
                    setDialog(null);
                    go("projects");
                  }}
                >
                  {t("useTemplate")}
                </button>
                <IconButton
                  label={t("delete")}
                  onClick={() =>
                    confirm(t("confirmPermanent"), () =>
                      mutate(
                        (n) =>
                          (n.templates = n.templates.filter(
                            (x) => x.id !== template.id,
                          )),
                      ),
                    )
                  }
                >
                  <Trash2 size={18} />
                </IconButton>
              </div>
            ))
          ) : (
            <div className="empty-inline">
              <Copy size={34} />
              <p>{t("emptyTemplates")}</p>
            </div>
          )}
        </Modal>
      )}
      {dialog?.type === "bin" && (
        <Modal
          title={t("bin")}
          onClose={() => setDialog(null)}
          footer={
            deletedProjects.length + deletedTasks.length > 0 ? (
              <button
                className="button danger"
                onClick={() =>
                  confirm(t("confirmPermanent"), () => {
                    mutate((n) => {
                      const ids = n.projects
                        .filter((p) => p.deletedAt)
                        .map((p) => p.id);
                      n.projects = n.projects.filter((p) => !p.deletedAt);
                      n.tasks = n.tasks.filter(
                        (task) =>
                          !task.deletedAt && !ids.includes(task.projectId),
                      );
                    });
                  })
                }
              >
                {t("deleteAll")}
              </button>
            ) : null
          }
        >
          {[
            ...deletedProjects.map((p) => ({
              id: p.id,
              title: p.emoji + " " + p.name,
              project: true,
            })),
            ...deletedTasks.map((task) => ({
              id: task.id,
              title: task.title,
              project: false,
            })),
          ].map((item) => (
            <div className="bin-row" key={item.id}>
              <span>{item.title}</span>
              <IconButton
                label={t("restore")}
                onClick={() => {
                  mutate((n) => {
                    const collection = item.project ? n.projects : n.tasks;
                    delete collection.find((x) => x.id === item.id)!.deletedAt;
                  });
                  toast(t("restored"));
                }}
              >
                <Undo2 size={19} />
              </IconButton>
              <IconButton
                label={t("permanentDelete")}
                onClick={() =>
                  confirm(t("confirmPermanent"), () =>
                    mutate((n) => {
                      if (item.project) {
                        n.projects = n.projects.filter((p) => p.id !== item.id);
                        n.tasks = n.tasks.filter(
                          (task) => task.projectId !== item.id,
                        );
                      } else
                        n.tasks = n.tasks.filter((task) => task.id !== item.id);
                    }),
                  )
                }
              >
                <Trash2 size={19} />
              </IconButton>
            </div>
          ))}
          {!deletedProjects.length && !deletedTasks.length && (
            <div className="empty-inline">
              <Trash2 size={34} />
              <p>{t("emptyBin")}</p>
            </div>
          )}
        </Modal>
      )}
      {confirmState && (
        <Modal
          title={t("confirm")}
          onClose={() => setConfirm(null)}
          footer={
            <>
              <button
                className="button secondary"
                onClick={() => setConfirm(null)}
              >
                {t("cancel")}
              </button>
              <button
                className="button primary"
                onClick={() => {
                  confirmState.action();
                  setConfirm(null);
                }}
              >
                {t("confirm")}
              </button>
            </>
          }
        >
          <p className="confirm-text">{confirmState.text}</p>
        </Modal>
      )}
      {notice && (
        <div role="status" className="toast">
          <Check size={19} />
          <span>{notice}</span>
          {history.current.length > 0 && (
            <button onClick={undo}>{t("undo")}</button>
          )}
          <IconButton label={t("cancel")} onClick={() => setNotice("")}>
            <X size={17} />
          </IconButton>
        </div>
      )}
    </>
  );
}
