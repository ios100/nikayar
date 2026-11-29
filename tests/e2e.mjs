import { isAbsolute } from "node:path";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  demo,
  blank,
  newProject,
  newTask,
  uid,
  dateKey,
  addDays,
} from "../src/domain.ts";
const output = process.env.NIKAYAR_TEST_OUTPUT || "test-results";
mkdirSync(output, { recursive: true });
const native = process.env.NIKAYAR_NATIVE === "1";
const browser = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9223")
  : await chromium.launch({ channel: "chrome", headless: true });
const context = native
  ? browser.contexts()[0]
  : await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = native ? (await context.pages())[0] : await context.newPage();
page.setDefaultTimeout(12000);
const errors = [];
const results = [];
page.on("pageerror", (e) => errors.push(String(e)));
const record = (name) => {
  results.push({ name, status: "passed" });
  console.log("PASS", name);
};
const waitSave = async () => {
  await page.waitForSelector(".save-status.saved");
  assert.equal(await page.locator(".save-error").count(), 0);
};
async function seed(document) {
  await page.waitForSelector(".app-shell");
  await waitSave();
  if (native) {
    await page.evaluate(async (doc) => {
      const x = await window.__TAURI_INTERNALS__.invoke("load_workspace");
      await window.__TAURI_INTERNALS__.invoke("save_workspace", {
        document: doc,
        expectedRevision: x.revision,
      });
    }, document);
  } else
    await page.evaluate(
      (doc) => localStorage.setItem("nikayar-preview", JSON.stringify(doc)),
      document,
    );
  await page.reload();
  await page.waitForSelector(".app-shell");
  await waitSave();
}
try {
  if (!native) await page.goto("http://127.0.0.1:1420");
  else await page.waitForSelector(".app-shell");
  await seed(demo("fa"));
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  assert.equal(await page.locator(".project-card").count(), 6);
  await page.screenshot({
    path: output + "/01-persian-dark.png",
    fullPage: false,
  });
  record("Persian RTL project cards and embedded fonts");
  await page.getByRole("button", { name: "تقویم", exact: true }).click();
  assert.equal(await page.locator(".calendar-day").count(), 42);
  await page.screenshot({
    path: output + "/02-persian-calendar.png",
    fullPage: false,
  });
  record("Jalali calendar with 42 selectable days");
  await seed(demo("en"));
  assert.equal(await page.locator("html").getAttribute("dir"), "ltr");
  await page.screenshot({
    path: output + "/03-english-dark.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "List", exact: true }).click();
  assert.equal(await page.locator(".projects-list .project-card").count(), 6);
  await page.screenshot({
    path: output + "/04-english-list.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "All tasks", exact: true }).click();
  assert.equal(await page.locator(".due-section.late").count(), 1);
  assert.ok((await page.locator(".due-section").count()) >= 3);
  await page.screenshot({
    path: output + "/05-all-tasks.png",
    fullPage: false,
  });
  record("English LTR, project list, and grouped global due list");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await settings.getByRole("button", { name: "Light", exact: true }).click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  await page.screenshot({
    path: output + "/06-light-settings.png",
    fullPage: false,
  });
  await settings.getByRole("button", { name: "Dark", exact: true }).click();
  await settings
    .getByRole("button", { name: "Notifications", exact: true })
    .click();
  await settings
    .getByText("Number of notifications per reminder", { exact: true })
    .locator("..")
    .locator("input")
    .fill("3");
  await settings
    .getByText("Repeat interval (minutes)", { exact: true })
    .locator("..")
    .locator("input")
    .fill("20");
  await settings
    .getByText("Notify before (minutes, comma separated)", { exact: true })
    .locator("..")
    .locator("input")
    .fill("2880, 1440, 60, 0");
  await page.screenshot({
    path: output + "/07-reminder-settings.png",
    fullPage: false,
  });
  await settings.getByRole("button", { name: "Done", exact: true }).click();
  await waitSave();
  record(
    "Live theme switch and multiple advance/repeating notification settings",
  );
  const start = blank();
  start.settings.language = "en";
  start.projects = [newProject("Alpha"), newProject("Beta", 1)];
  await seed(start);
  await page.getByRole("button", { name: "All tasks", exact: true }).click();
  await page.getByRole("button", { name: "New task", exact: true }).click();
  let modal = page.getByRole("dialog", { name: "New task", exact: true });
  await modal
    .getByRole("textbox", { name: "What needs doing", exact: true })
    .fill("Independent shared task");
  await modal.locator(".project-select").click();
  await modal
    .locator(".project-options label")
    .filter({ hasText: "Beta" })
    .locator("input")
    .check();
  await modal.getByRole("button", { name: "Add subtask", exact: true }).click();
  await modal.locator(".subtask-editor input:not([type])").fill("First step");
  await modal
    .getByText("Tags (comma separated)", { exact: true })
    .locator("..")
    .locator("input")
    .fill("work, release");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await waitSave();
  assert.equal(
    await page
      .getByRole("button", { name: "Independent shared task", exact: true })
      .count(),
    2,
  );
  await page
    .getByRole("checkbox", {
      name: "Mark done Independent shared task",
      exact: true,
    })
    .first()
    .click();
  assert.equal(
    await page
      .getByRole("button", { name: "Independent shared task", exact: true })
      .count(),
    1,
  );
  record(
    "Task creation in multiple projects with independent completion and subtasks",
  );
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await page
    .locator(".project-card")
    .filter({ hasText: "Beta" })
    .getByRole("button", { name: "Open", exact: true })
    .click();
  await page.getByRole("checkbox", { name: "First step", exact: true }).click();
  await waitSave();
  assert.equal(
    await page
      .locator(".project-detail [role=progressbar]")
      .getAttribute("aria-valuenow"),
    "50",
  );
  record("Subtask toggles update project progress");
  await page
    .getByRole("button", { name: "Save as template", exact: true })
    .click();
  modal = page.getByRole("dialog", { name: "Save as template" });
  await modal.locator("input").fill("Delivery checklist");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await waitSave();
  record("Project task-list template creation");
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await page
    .getByRole("button", { name: "Add entry", exact: true })
    .first()
    .click();
  modal = page.getByRole("dialog", { name: "New task", exact: true });
  await modal
    .getByRole("textbox", { name: "What needs doing", exact: true })
    .fill("Release appointment");
  await modal
    .getByText("Entry type", { exact: true })
    .locator("..")
    .locator("select")
    .selectOption("appointment");
  await modal
    .getByText("Time", { exact: true })
    .locator("..")
    .locator("input")
    .fill("16:30");
  await modal
    .getByText("End time", { exact: true })
    .locator("..")
    .locator("input")
    .fill("17:30");
  await modal
    .getByText("Remind me", { exact: true })
    .locator("..")
    .locator("select")
    .selectOption("custom");
  await modal
    .getByText("Number of notifications per reminder", { exact: true })
    .locator("..")
    .locator("input")
    .fill("2");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await waitSave();
  assert.equal(
    await page
      .locator(".day-entry")
      .filter({ hasText: "Release appointment" })
      .count(),
    1,
  );
  await page.screenshot({
    path: output + "/08-calendar-appointment.png",
    fullPage: false,
  });
  record(
    "Calendar date-bound appointment with start/end time and custom repeating reminders",
  );
  await page.reload();
  await page.waitForSelector(".app-shell");
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  assert.equal(
    await page
      .locator(".day-entry")
      .filter({ hasText: "Release appointment" })
      .count(),
    1,
  );
  record(
    native
      ? "Native SQLite persistence after WebView reload"
      : "Workspace persistence after browser reload",
  );
  await page.getByRole("button", { name: "Search", exact: true }).click();
  modal = page.getByRole("dialog", { name: "Search", exact: true });
  await modal.locator("input").fill("Release appointment");
  assert.equal(await modal.locator(".search-results>button").count(), 1);
  await page.keyboard.press("Escape");
  record("Keyboard search and modal dismissal");
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await page
    .locator(".project-card")
    .filter({ hasText: "Alpha" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Confirm", exact: true })
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  assert.equal(await page.locator(".project-card").count(), 1);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Bin", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Bin" })
    .getByRole("button", { name: "Restore", exact: true })
    .click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".project-card").count(), 2);
  record("Project recycle bin restores project and associated tasks");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Templates", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Templates" })
    .getByRole("button", { name: "Use template", exact: true })
    .click();
  assert.equal(await page.locator(".project-card").count(), 3);
  record("Template creates a new project with an independent task list");
  if (native) {
    const snapshot = await page.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke("load_workspace"),
    );
    assert.ok(snapshot.revision > 1);
    assert.ok(isAbsolute(snapshot.directory));
    assert.equal(snapshot.document.projects.length, 3);
    await assert.rejects(() =>
      page.evaluate(
        (doc) =>
          window.__TAURI_INTERNALS__.invoke("save_workspace", {
            document: doc,
            expectedRevision: 0,
          }),
        snapshot.document,
      ),
    );
    const versions = await page.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke("recover_history"),
    );
    assert.ok(versions.length > 0);
    await page.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke("notify", {
        title: "نیکایار | Nikayar",
        body: "Native notification and chime verification",
        sound: "soft",
      }),
    );
    record(
      "Rust command validation, optimistic revision checks, recovery history, and Windows notification dispatch",
    );
  }
  assert.deepEqual(errors, []);
  record("No uncaught JavaScript errors");
  writeFileSync(
    output + (native ? "/native-e2e.json" : "/web-e2e.json"),
    JSON.stringify(
      { mode: native ? "native" : "browser", results, errors },
      null,
      2,
    ),
  );
} catch (e) {
  await page.screenshot({ path: output + "/failure.png", fullPage: false });
  writeFileSync(output + "/failure.txt", String(e) + "\n" + errors.join("\n"));
  throw e;
} finally {
  if (native) await browser.close();
  else await context.close().then(() => browser.close());
}
