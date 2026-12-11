import { useState } from "react";
import {
  ChevronRight,
  Download,
  Upload,
  FolderOpen,
  Trash2,
  Copy,
  Globe,
  Bell,
  UserRound,
  ContactRound,
  Info,
  Palette,
  History,
  BookOpen,
  ExternalLink,
} from "lucide-react";
import {
  Workspace,
  Settings,
  countries,
  demo,
  uid,
  useTemplate,
} from "./domain";
import { T } from "./i18n";
import {
  Modal,
  Field,
  Segments,
  ReminderFields,
  IconButton,
} from "./components";
import {
  native,
  exportFile,
  importFile,
  notify,
  dataDirectory,
} from "./storage";
import { invoke } from "@tauri-apps/api/core";
import { useSync } from "./useSync";
import { ProfileSettings } from "./Profile";
import { Profile } from "./profileStore";
type Sync = ReturnType<typeof useSync>;
export function SettingsPanel({
  workspace,
  profile,
  onProfileChange,
  update,
  onClose,
  t,
  toast,
  onBin,
  onTemplates,
  confirm,
  sync,
}: {
  workspace: Workspace;
  profile: Profile;
  onProfileChange: (profile: Profile) => void;
  update: (w: Workspace) => void;
  onClose: () => void;
  t: T;
  toast: (s: string) => void;
  onBin: () => void;
  onTemplates: () => void;
  confirm: (text: string, action: () => void) => void;
  sync: Sync;
}) {
  const [section, setSection] = useState("display");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [history, setHistory] = useState<
    { revision: number; date: string }[] | null
  >(null);
  const s = workspace.settings;
  const change = (patch: Partial<Settings>) =>
    update({ ...workspace, settings: { ...s, ...patch } });
  const exportBackup = async () => {
    if (
      await exportFile(
        JSON.stringify(workspace, null, 2),
        "nikayar-backup-" + new Date().toISOString().slice(0, 10) + ".json",
      )
    )
      toast(t("exported"));
  };
  const importBackup = async () => {
    try {
      const w = await importFile();
      if (w)
        confirm(t("importConfirm"), () => {
          update(w);
          toast(t("imported"));
        });
    } catch (e) {
      toast(String(e));
    }
  };
  const menus = [
    ["display", t("display"), Palette],
    ["profile", t("profile"), ContactRound],
    ["region", t("region"), Globe],
    ["notifications", t("notifications"), Bell],
    ["account", t("account"), UserRound],
    ["data", t("yourData"), FolderOpen],
    ["about", t("about"), Info],
  ] as const;
  return (
    <Modal
      title={t("settings")}
      wide
      onClose={onClose}
      footer={
        <button className="button primary" onClick={onClose}>
          {t("done")}
        </button>
      }
    >
      <div className="settings-tabs">
        {menus.map(([id, label, Icon]) => (
          <button
            type="button"
            key={id}
            className={section === id ? "active" : ""}
            onClick={() => setSection(id)}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>
      {section === "profile" && <ProfileSettings profile={profile} onChange={onProfileChange} t={t} />}
      {section === "display" && (
        <>
          <h3 className="section-label">{t("display")}</h3>
          <div className="settings-group">
            <div className="setting-row">
              <span>{t("theme")}</span>
              <Segments
                value={s.theme}
                onChange={(theme) =>
                  change({ theme: theme as Settings["theme"] })
                }
                options={(["system", "dark", "light"] as const).map((v) => ({
                  value: v,
                  label: t(v),
                }))}
              />
            </div>
            <label className="setting-row">
              <span>{t("showUsage")}</span>
              <input
                type="checkbox"
                checked={s.showUsage}
                onChange={(e) => change({ showUsage: e.target.checked })}
              />
            </label>
            <div className="setting-row">
              <span>{t("language")}</span>
              <Segments
                value={s.language}
                onChange={(language) =>
                  change({ language: language as Settings["language"] })
                }
                options={[
                  { value: "fa", label: "فارسی" },
                  { value: "en", label: "English" },
                ]}
              />
            </div>
          </div>
          <h3 className="section-label">{t("yourProjects")}</h3>
          <div className="settings-group">
            <button className="setting-row clickable" onClick={onTemplates}>
              <span>{t("templates")}</span>
              <ChevronRight />
            </button>
            <button className="setting-row clickable" onClick={onBin}>
              <span>{t("bin")}</span>
              <ChevronRight />
            </button>
            <button
              className="setting-row clickable"
              onClick={() => setSection("about")}
            >
              <span>{t("help")}</span>
              <ChevronRight />
            </button>
          </div>
          <h3 className="section-label">{t("fonts")}</h3>
          <div className="settings-group">
            <Field label={t("fontFa")}>
              <select
                value={s.fontFa}
                onChange={(e) => change({ fontFa: e.target.value })}
              >
                {["Vazirmatn", "Noto Sans Arabic", "Noto Naskh Arabic"].map(
                  (f) => (
                    <option key={f}>{f}</option>
                  ),
                )}
              </select>
            </Field>
            <Field label={t("fontEn")}>
              <select
                value={s.fontEn}
                onChange={(e) => change({ fontEn: e.target.value })}
              >
                {["Inter", "Roboto", "Vazirmatn"].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </Field>
            <p className="font-preview">
              نیکایار، همراه کارهای روزانهٔ شما
              <br />
              <span style={{ fontFamily: `'${s.fontEn} Variable'` }}>
                Nikayar, a little clarity for every day.
              </span>
            </p>
          </div>
        </>
      )}
      {section === "region" && (
        <>
          <h3 className="section-label">{t("region")}</h3>
          <div className="settings-group">
            <Field label={t("country")}>
              <select
                value={s.country}
                onChange={(e) => {
                  const country = countries.find(
                    (c) => c.code === e.target.value,
                  )!;
                  change({ country: country.code, timeZone: country.zone });
                }}
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {s.language === "fa" ? c.fa : c.en}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("timeZone")}>
              <select
                value={s.timeZone}
                onChange={(e) => change({ timeZone: e.target.value })}
              >
                {[
                  ...new Set([
                    s.timeZone,
                    ...Intl.supportedValuesOf("timeZone"),
                    "UTC",
                  ]),
                ]
                  .sort()
                  .map((z) => (
                    <option key={z}>{z}</option>
                  ))}
              </select>
            </Field>
            <Field label={t("calendarSystem")}>
              <select
                value={s.calendar}
                onChange={(e) =>
                  change({ calendar: e.target.value as Settings["calendar"] })
                }
              >
                <option value="auto">{t("automatic")}</option>
                <option value="persian">{t("persian")}</option>
                <option value="gregory">{t("gregorian")}</option>
              </select>
            </Field>
            <Field label={t("weekStart")}>
              <select
                value={s.weekStart}
                onChange={(e) =>
                  change({ weekStart: e.target.value as Settings["weekStart"] })
                }
              >
                {(["auto", "saturday", "sunday", "monday"] as const).map(
                  (k) => (
                    <option key={k} value={k}>
                      {t(k === "auto" ? "automatic" : k)}
                    </option>
                  ),
                )}
              </select>
            </Field>
            <p className="muted">
              {new Intl.DateTimeFormat(
                s.language === "fa" ? "fa-IR" : "en-US",
                {
                  dateStyle: "full",
                  timeStyle: "long",
                  timeZone: s.timeZone,
                  calendar:
                    s.calendar === "auto"
                      ? s.language === "fa"
                        ? "persian"
                        : "gregory"
                      : s.calendar,
                },
              ).format(new Date())}
            </p>
          </div>
        </>
      )}
      {section === "notifications" && (
        <>
          <h3 className="section-label">{t("notifications")}</h3>
          <div className="settings-group">
            <ReminderFields
              value={s.reminder}
              onChange={(reminder) => change({ reminder })}
              t={t}
            />
            <button
              className="button secondary"
              onClick={async () => {
                try {
                  await notify(
                    t("notificationTitle"),
                    t("notificationBody"),
                    s.reminder.sound,
                  );
                  toast(t("notificationSent"));
                } catch (e) {
                  toast(String(e));
                }
              }}
            >
              <Bell size={18} />
              {t("testNotification")}
            </button>
            <label className="setting-row">
              <span>{t("closeToTray")}</span>
              <input
                type="checkbox"
                checked={s.closeToTray}
                onChange={(e) => change({ closeToTray: e.target.checked })}
              />
            </label>
            <p className="muted">{t("reminderHelp")}</p>
          </div>
        </>
      )}
      {section === "account" && (
        <>
          <h3 className="section-label">{t("account")}</h3>
          <div className="settings-group">
            <p className="muted">{t("syncHelp")}</p>
            <Field label={t("serverUrl")}>
              <input
                type="url"
                dir="ltr"
                disabled={!!sync.account}
                value={s.syncUrl}
                onChange={(e) => change({ syncUrl: e.target.value })}
              />
            </Field>
            {sync.account ? (
              <>
                <p>
                  {t("accountName")} <b dir="ltr">{sync.account.email}</b>
                </p>
                <div className="row">
                  <button
                    className="button primary"
                    disabled={sync.busy}
                    onClick={() => void sync.sync()}
                  >
                    {t(sync.busy ? "syncing" : "syncNow")}
                  </button>
                  <button
                    className="button secondary"
                    onClick={() => void sync.logout()}
                  >
                    {t("signOut")}
                  </button>
                </div>
                <small>{t("logoutHelp")}</small>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sync.login(email, password);
                }}
              >
                <Field label={t("email")}>
                  <input
                    type="email"
                    dir="ltr"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </Field>
                <Field label={t("password")}>
                  <input
                    type="password"
                    dir="ltr"
                    autoComplete="current-password"
                    minLength={10}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </Field>
                <div className="row">
                  <button
                    type="submit"
                    className="button primary"
                    disabled={sync.busy}
                  >
                    {t("signIn")}
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={
                      sync.busy || !email.includes("@") || password.length < 10
                    }
                    onClick={() => void sync.login(email, password, true)}
                  >
                    {t("register")}
                  </button>
                </div>
              </form>
            )}
            {sync.message && (
              <p className="muted">{t(sync.message as Parameters<T>[0])}</p>
            )}
            {sync.conflict && (
              <div className="conflict-panel">
                <p>{t("syncConflict")}</p>
                <button
                  className="button secondary"
                  onClick={() => void sync.sync("local")}
                >
                  {t("keepLocal")}
                </button>
                <button
                  className="button primary"
                  onClick={() => void sync.sync("remote")}
                >
                  {t("keepRemote")}
                </button>
              </div>
            )}
          </div>
        </>
      )}
      {section === "data" && (
        <>
          <h3 className="section-label">{t("yourData")}</h3>
          <div className="settings-group">
            <button
              className="setting-row clickable"
              onClick={() =>
                native ? void invoke("open_data_folder") : toast(dataDirectory)
              }
            >
              <span>
                <FolderOpen size={18} />
                {t("openFolder")}
              </span>
              <ChevronRight />
            </button>
            <button
              className="setting-row clickable"
              onClick={() => void exportBackup()}
            >
              <span>
                <Download size={18} />
                {t("exportBackup")}
              </span>
              <ChevronRight />
            </button>
            <button
              className="setting-row clickable"
              onClick={() => void importBackup()}
            >
              <span>
                <Upload size={18} />
                {t("importBackup")}
              </span>
              <ChevronRight />
            </button>
            <button
              className="setting-row clickable"
              disabled={!native}
              onClick={async () => setHistory(await invoke("recover_history"))}
            >
              <span>
                <History size={18} />
                {t("recovery")}
              </span>
              <ChevronRight />
            </button>
          </div>
          <small dir="ltr" className="data-directory">
            {dataDirectory}
          </small>
          {history && (
            <div className="history-list">
              {history.map((h) => (
                <button
                  key={h.revision}
                  className="setting-row"
                  onClick={() =>
                    confirm(t("restoreVersion"), async () => {
                      const doc = await invoke<Workspace>("load_history", {
                        revision: h.revision,
                      });
                      update(doc);
                      setHistory(null);
                      toast(t("restored"));
                    })
                  }
                >
                  <span>
                    #{h.revision} ·{" "}
                    {new Date(h.date).toLocaleString(
                      s.language === "fa" ? "fa-IR" : "en-US",
                    )}
                  </span>
                  <History size={17} />
                </button>
              ))}
            </div>
          )}
          <h3 className="section-label">{t("demo")}</h3>
          <div className="settings-group">
            <button
              className="setting-row clickable"
              onClick={() =>
                confirm(t("demoConfirm"), () => update(demo(s.language)))
              }
            >
              {t("demo")}
              <ChevronRight />
            </button>
            <button
              className="setting-row clickable danger"
              onClick={() =>
                confirm(t("emptyConfirm"), () =>
                  update({
                    ...workspace,
                    projects: workspace.projects.map((p) => ({
                      ...p,
                      deletedAt: new Date().toISOString(),
                    })),
                    tasks: workspace.tasks.map((task) => ({
                      ...task,
                      deletedAt: new Date().toISOString(),
                    })),
                  }),
                )
              }
            >
              {t("emptyWorkspace")}
              <Trash2 size={18} />
            </button>
          </div>
        </>
      )}
      {section === "about" && (
        <div className="about">
          <div className="about-logo">✓</div>
          <h2>{t("brand")}</h2>
          <p>{t("appVersion")}</p>
          <p>{t("author")}</p>
          <div className="author-details" dir="ltr">
            <a href="https://mehdi-karami.ir" target="_blank" rel="noreferrer">
              mehdi-karami.ir
            </a>
            <a href="mailto:solar_mehdi@yahoo.con">solar_mehdi@yahoo.con</a>
            <span>09361619032 · 09351619033</span>
          </div>
          <div className="settings-group help-box">
            <h3>{t("help")}</h3>
            <p>{t("helpText")}</p>
            <p dir="ltr">{t("shortcutHelp")}</p>
          </div>
        </div>
      )}
    </Modal>
  );
}
