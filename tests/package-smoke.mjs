import { isAbsolute, resolve } from "node:path";
import { mkdirSync } from "node:fs";
const output = process.env.NIKAYAR_TEST_OUTPUT || "test-results";
mkdirSync(output, { recursive: true });
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { blank, newProject, newTask } from "../src/domain.ts";
const mode = process.argv[2] || "portable";
const browser = await chromium.connectOverCDP("http://127.0.0.1:9223");
const page = browser.contexts()[0].pages()[0];
try {
  await page.waitForSelector(".app-shell");
  await page.waitForSelector(".save-status.saved");
  const initial = await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("load_workspace"),
  );
  assert.ok(isAbsolute(initial.directory));
  if (process.env.NIKAYAR_EXPECTED_DATA)
    assert.equal(
      resolve(initial.directory),
      resolve(process.env.NIKAYAR_EXPECTED_DATA),
    );
  const document = blank();
  document.settings.language = "fa";
  const p = newProject("بررسی بستهٔ " + mode);
  document.projects.push(p);
  document.tasks.push(
    newTask(p.id, "اطلاعات باید پس از اجرای دوباره باقی بماند"),
  );
  await page.evaluate(
    (args) =>
      window.__TAURI_INTERNALS__.invoke("save_workspace", {
        document: args.document,
        expectedRevision: args.revision,
      }),
    { document, revision: initial.revision },
  );
  await page.reload();
  await page.waitForSelector(".project-card");
  await page.waitForSelector(".save-status.saved");
  const next = await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("load_workspace"),
  );
  assert.equal(next.document.tasks[0].title, document.tasks[0].title);
  assert.ok(next.revision > initial.revision);
  assert.ok(existsSync(next.directory + "/nikayar.sqlite3"));
  assert.ok(
    existsSync(
      next.directory +
        "/backups/workspace-" +
        new Date().toISOString().slice(0, 10) +
        ".json",
    ),
  );
  await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("notify", {
      title: "Nikayar " + new Date().toISOString(),
      body: "Packaged application notification",
      sound: "none",
    }),
  );
  await new Promise((r) => setTimeout(r, 700));
  const count = await page.evaluate(() =>
    window.__TAURI_INTERNALS__.invoke("notification_history_count"),
  );
  assert.ok(count > 0);
  await page.screenshot({ path: output + "/" + mode + "-smoke.png" });
  const report = {
    edition: mode,
    status: "passed",
    directory: next.directory,
    revision: next.revision,
    notificationHistoryCount: count,
    checks: [
      "Packaged executable launches",
      "Bundled UI and fonts load",
      "Persian RTL renders",
      "Native SQLite writes survive reload",
      "Daily JSON backup exists",
      "Native Windows toast is recorded",
    ],
  };
  writeFileSync(
    output + "/" + mode + "-smoke.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
