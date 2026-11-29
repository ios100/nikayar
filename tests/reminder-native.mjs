import { isAbsolute, resolve } from "node:path";
import { mkdirSync } from "node:fs";
const output = process.env.NIKAYAR_TEST_OUTPUT || "test-results";
mkdirSync(output, { recursive: true });
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { writeFileSync } from "node:fs";
import { blank, newProject, newTask, dateKey } from "../src/domain.ts";
const browser = await chromium.connectOverCDP("http://127.0.0.1:9223");
const page = browser.contexts()[0].pages()[0];
try {
  const w = blank();
  w.settings.language = "en";
  w.settings.timeZone = "UTC";
  const p = newProject("Reminder verification");
  w.projects.push(p);
  const now = new Date();
  const task = newTask(p.id, "Scheduled native reminder", dateKey(now, "UTC"));
  task.dueTime = now.toISOString().slice(11, 16);
  task.reminder = {
    enabled: true,
    offsets: [0],
    repeats: 1,
    interval: 15,
    sound: "none",
  };
  w.tasks.push(task);
  const snapshot = await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("load_workspace"),
  );
  await page.evaluate(
    async (args) => {
      await window.__TAURI_INTERNALS__.invoke("save_workspace", {
        document: args.document,
        expectedRevision: args.revision,
      });
    },
    { document: w, revision: snapshot.revision },
  );
  await page.reload();
  const db = new DatabaseSync(snapshot.directory + "/nikayar.sqlite3", {
    readOnly: true,
  });
  let rows = [];
  for (let i = 0; i < 30; i++) {
    rows = db
      .prepare("SELECT * FROM notification_log WHERE key LIKE ?")
      .all(task.id + ":%");
    if (rows.length) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.equal(
    rows.length,
    1,
    "Scheduled reminder should be dispatched by the Rust worker",
  );
  await new Promise((r) => setTimeout(r, 11000));
  assert.equal(
    db
      .prepare(
        "SELECT count(*) AS count FROM notification_log WHERE key LIKE ?",
      )
      .get(task.id + ":%").count,
    1,
    "Repeated scheduler scan must not redispatch the same occurrence",
  );
  await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("notify", {
      title: "نیکایار | Nikayar",
      body: "Verified Windows notification history",
      sound: "soft",
    }),
  );
  await new Promise((r) => setTimeout(r, 800));
  const delivered = await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("notification_history_count"),
  );
  assert.ok(
    delivered > 0,
    "Windows notification history should include a Nikayar toast",
  );
  db.close();
  const result = {
    results: [
      {
        name: "Rust worker dispatches a due reminder from persisted SQLite data",
        status: "passed",
      },
      {
        name: "Persistent occurrence key prevents duplicate dispatch on subsequent scans",
        status: "passed",
      },
      {
        name: "WinRT accepts the toast and records it in Nikayar notification history",
        status: "passed",
      },
    ],
    notificationHistoryCount: delivered,
  };
  writeFileSync(
    output + "/reminder-native.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
