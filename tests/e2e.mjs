import { isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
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
const readTasks = () => page.evaluate(async (native) => (native
  ? (await window.__TAURI_INTERNALS__.invoke("load_workspace")).document
  : JSON.parse(localStorage.getItem("nikayar-preview"))).tasks, native);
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

  const cardNamed = (name) =>
    page.locator(".project-card").filter({
      has: page.getByRole("button", { name, exact: true }),
    });
  const cardNames = () =>
    page.locator(".project-heading > button").allTextContents();
  async function expectOrder(names) {
    await page.waitForFunction(
      (expected) =>
        Array.from(
          document.querySelectorAll(".project-heading > button"),
          (button) => button.textContent,
        ).join("|") === expected.join("|"),
      names,
    );
    assert.deepEqual(await cardNames(), names);
  }

  await seed(blank());
  await page.locator(".empty-state .button.primary").click();
  modal = page.getByRole("dialog", { name: "پروژهٔ جدید", exact: true });
  await modal.locator("input").first().fill("آزمون نماد");
  const palette = modal.locator(".emoji-palette");
  assert.ok((await palette.getByRole("button").count()) >= 80);
  const compass = palette.getByRole("button", { name: "🧭", exact: true });
  await compass.click();
  assert.equal(await compass.getAttribute("aria-pressed"), "true");
  await modal.getByRole("button", { name: "ذخیره", exact: true }).click();
  await waitSave();
  await page.reload();
  await cardNamed("آزمون نماد").waitFor();
  assert.equal(
    await cardNamed("آزمون نماد").locator(".project-emoji").innerText(),
    "🧭",
  );
  record(
    "Expanded project symbols support choosing, saving and reloading a new symbol",
  );

  const board = blank();
  board.settings.language = "en";
  const zulu = newProject("Zulu", 0);
  const bravo = newProject("Bravo", 1);
  const alpha = newProject("Alpha", 2);
  const charlie = newProject("Charlie", 3);
  const trashed = newProject("Trashed", 4);
  trashed.deletedAt = new Date().toISOString();
  board.projects = [zulu, bravo, alpha, charlie, trashed];
  board.tasks = [
    { ...newTask(zulu.id, "Completed archived work"), done: true },
    { ...newTask(alpha.id, "Some completed work"), done: true },
    newTask(alpha.id, "Some open work"),
  ];
  await seed(board);
  const filters = page.getByRole("combobox", { name: "Filter", exact: true });
  const sorts = page.getByRole("combobox", { name: "Sort", exact: true });
  await cardNamed("Zulu")
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expectOrder(["Zulu", "Bravo", "Alpha", "Charlie"]);
  await filters.selectOption("archived");
  await expectOrder(["Zulu"]);
  await filters.selectOption("active");
  await expectOrder(["Bravo", "Alpha", "Charlie"]);
  await filters.selectOption("all");
  assert.equal(await cardNamed("Trashed").count(), 0);
  assert.equal(
    await cardNamed("Zulu")
      .getByRole("progressbar")
      .getAttribute("aria-valuenow"),
    "100",
  );
  record(
    "Archiving keeps a project in All projects and shows it in the Archived filter",
  );

  assert.equal(
    await page
      .locator(".project-card")
      .getByText(/All caught up/)
      .count(),
    0,
  );
  assert.equal(await cardNamed("Bravo").locator(".project-preview").count(), 0);
  await page.getByRole("button", { name: "All tasks", exact: true }).click();
  assert.equal(
    await page.getByText("Some open work", { exact: true }).count(),
    1,
  );
  assert.equal(
    await page.getByText("Completed archived work", { exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  record(
    "Project cards omit the catch-up message while the outstanding view keeps its task rules",
  );

  const pin = cardNamed("Bravo");
  const pinPosition = await pin.boundingBox();
  await pin.getByRole("button", { name: "Pin project", exact: true }).click();
  assert.deepEqual(await pin.boundingBox(), pinPosition);
  assert.equal(
    await pin
      .getByRole("button", { name: "Unpin project", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  const handle = (name) =>
    cardNamed(name).getByRole("button", { name: "Reorder project " + name });
  assert.equal(await handle("Bravo").isDisabled(), true);
  assert.equal(
    await handle("Charlie").evaluate((el) => getComputedStyle(el).cursor),
    "grab",
  );
  await handle("Charlie").dragTo(cardNamed("Zulu").locator(".project-heading"));
  await expectOrder(["Charlie", "Bravo", "Zulu", "Alpha"]);
  const pinAfterDrag = await pin.boundingBox();
  assert.equal(pinAfterDrag.x, pinPosition.x);
  assert.equal(pinAfterDrag.y, pinPosition.y);
  await sorts.selectOption("name");
  await expectOrder(["Alpha", "Bravo", "Charlie", "Zulu"]);
  assert.equal(await handle("Zulu").isDisabled(), true);
  await sorts.selectOption("order");
  await expectOrder(["Charlie", "Bravo", "Zulu", "Alpha"]);
  await page.getByRole("button", { name: "List", exact: true }).click();
  await handle("Alpha").dragTo(
    cardNamed("Charlie").locator(".project-heading"),
  );
  await expectOrder(["Alpha", "Bravo", "Charlie", "Zulu"]);
  await sorts.selectOption("name");
  await expectOrder(["Alpha", "Bravo", "Charlie", "Zulu"]);
  assert.equal(await handle("Zulu").isDisabled(), true);
  await sorts.selectOption("progress");
  await expectOrder(["Zulu", "Alpha", "Bravo", "Charlie"]);
  await sorts.selectOption("order");
  await expectOrder(["Alpha", "Bravo", "Charlie", "Zulu"]);
  await waitSave();
  await page.reload();
  await expectOrder(["Alpha", "Bravo", "Charlie", "Zulu"]);
  record(
    "Pin stays in its manual slot, both layouts drag, and name/progress sorting preserves the saved manual order",
  );

  const completion = blank();
  completion.settings.language = "en";
  const projectToFinish = newProject("Delivery");
  const pendingProject = { ...newProject("Waiting", 1), status: "pending" };
  const recurringProject = newProject("Recurring", 2);
  const editorProject = newProject("Editor", 3);
  completion.projects = [
    projectToFinish,
    pendingProject,
    recurringProject,
    editorProject,
  ];
  completion.tasks = [
    newTask(projectToFinish.id, "First delivery task"),
    newTask(projectToFinish.id, "Last delivery task"),
    newTask(pendingProject.id, "Waiting task"),
    {
      ...newTask(recurringProject.id, "Daily work", dateKey()),
      repeat: "daily",
    },
    {
      ...newTask(editorProject.id, "Already completed parent"),
      done: true,
      subtasks: [
        {
          id: uid(),
          title: "Unchecked step",
          done: false,
          dueDate: "",
          notes: "",
        },
      ],
    },
  ];
  await seed(completion);
  const statusOf = (name) => cardNamed(name).locator(".status-select");
  const checkCardTask = (projectName, taskTitle) =>
    cardNamed(projectName)
      .getByRole("checkbox", { name: "Mark done " + taskTitle, exact: true })
      .click();
  await checkCardTask("Delivery", "First delivery task");
  assert.equal(await statusOf("Delivery").inputValue(), "active");
  await checkCardTask("Delivery", "Last delivery task");
  assert.equal(await statusOf("Delivery").inputValue(), "finished");
  assert.equal(
    await cardNamed("Delivery")
      .getByRole("progressbar")
      .getAttribute("aria-valuenow"),
    "100",
  );
  await checkCardTask("Waiting", "Waiting task");
  assert.equal(await statusOf("Waiting").inputValue(), "pending");
  await checkCardTask("Recurring", "Daily work");
  assert.equal(await statusOf("Recurring").inputValue(), "finished");
  assert.equal(
    await cardNamed("Recurring")
      .getByRole("checkbox", { name: "Mark done Daily work" })
      .count(),
    0,
  );
  await statusOf("Delivery").selectOption("active");
  await waitSave();
  await page.reload();
  await statusOf("Delivery").waitFor();
  assert.equal(await statusOf("Delivery").inputValue(), "active");
  await statusOf("Delivery").selectOption("finished");
  await cardNamed("Delivery")
    .getByRole("button", { name: "Open", exact: true })
    .click();
  await page
    .getByRole("button", { name: "New task", exact: true })
    .last()
    .click();
  modal = page.getByRole("dialog", { name: "New task", exact: true });
  await modal
    .getByRole("textbox", { name: "What needs doing", exact: true })
    .fill("Work after completion");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("button", { name: "Work after completion", exact: true })
    .waitFor();
  await page.locator(".back-button").click();
  assert.equal(await statusOf("Delivery").inputValue(), "finished");
  await cardNamed("Editor")
    .getByRole("button", { name: "Open", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Already completed parent", exact: true })
    .click();
  modal = page.getByRole("dialog", { name: "Edit task", exact: true });
  await modal
    .getByRole("checkbox", { name: "Unchecked step", exact: true })
    .click();
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await page.locator(".back-button").click();
  assert.equal(await statusOf("Editor").inputValue(), "finished");
  record(
    "Completion updates only active projects and supports editing status and adding later tasks",
  );

  if (!native) await page.setViewportSize({ width: 860, height: 900 });
  for (const language of ["fa", "en"]) {
    const rtl = language === "fa";
    const doc = blank();
    doc.settings.language = language;
    const first = rtl ? "پروژه اول" : "First project";
    const second = rtl
      ? "پروژه دوم با یک عنوان طولانی برای آزمون خوانایی و انتخاب"
      : "Second project with a long name to check readability";
    const title = rtl ? "بازبینی کار" : "Review task";
    doc.projects = [newProject(first, 0), newProject(second, 1)];
    await seed(doc);
    await cardNamed(first)
      .getByRole("button", { name: rtl ? "باز کردن" : "Open", exact: true })
      .click();
    await page
      .getByRole("button", { name: rtl ? "کار جدید" : "New task", exact: true })
      .last()
      .click();
    modal = page.getByRole("dialog", {
      name: rtl ? "کار جدید" : "New task",
      exact: true,
    });
    const picker = modal.locator(".project-select");
    await picker.click();
    assert.equal(await picker.getAttribute("aria-expanded"), "true");
    const option = modal
      .locator(".project-options label")
      .filter({ hasText: second });
    const geometry = await option.evaluate((el) => {
      const row = el.getBoundingClientRect();
      const box = el.querySelector("input").getBoundingClientRect();
      const name = el
        .querySelector(".project-option-name")
        .getBoundingClientRect();
      return {
        fromRight: row.right - box.right,
        fromLeft: box.left - row.left,
        width: box.width,
        labelInRow: name.left >= row.left && name.right <= row.right,
      };
    });
    assert.equal(geometry.width, 20);
    assert.ok((rtl ? geometry.fromRight : geometry.fromLeft) <= 16);
    assert.ok(geometry.labelInRow);
    await option.getByText(second, { exact: true }).click();
    assert.equal(await option.getByRole("checkbox").isChecked(), true);
    assert.ok((await picker.innerText()).includes(second));
    const types = modal.locator(".editor-form .form-grid select").nth(1);
    const expected = rtl
      ? [
          "امکان جدید یا بهبود",
          "رفع مشکل",
          "پیشنهاد برای بررسی",
          "رسیدگی دوره‌ای",
        ]
      : [
          "New feature / update",
          "Fix a problem",
          "Work suggestion",
          "Routine upkeep",
        ];
    assert.deepEqual(
      (await types.getByRole("option").allTextContents()).map((label) =>
        label.trim().split(" ").slice(1).join(" "),
      ),
      expected,
    );
    const clippedOptions = await modal
      .locator(".task-type-controls select")
      .evaluateAll((selects) => {
        const context = document.createElement("canvas").getContext("2d");
        return selects.flatMap((select) => {
          const style = getComputedStyle(select);
          context.font = [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
          const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
          return Array.from(select.options, (option) => option.text.trim()).filter(
            (label) => context.measureText(label).width + padding + 20 > select.clientWidth,
          );
        });
      });
    assert.deepEqual(clippedOptions, [], "Type and priority labels fit at minimum width");
    await types.selectOption("idea");
    await modal.locator("input").first().fill(title);
    await page.screenshot({
      path: output + "/project-picker-" + language + ".png",
    });
    await modal
      .getByRole("button", { name: rtl ? "ذخیره" : "Save", exact: true })
      .click();
    await waitSave();
    await page.locator(".back-button").click();
    await cardNamed(second)
      .getByRole("button", { name: rtl ? "باز کردن" : "Open", exact: true })
      .click();
    await page.getByRole("button", { name: title, exact: true }).click();
    assert.equal(
      await page
        .getByRole("dialog")
        .locator(".editor-form .form-grid select")
        .nth(1)
        .inputValue(),
      "idea",
    );
  }
  record(
    "The project picker aligns and saves multiple choices in Persian RTL and English LTR",
  );
  record(
    "The four task types use clear bilingual labels and retain their stored values",
  );

  const scheduled = blank();
  scheduled.settings.language = "en";
  const scheduleProject = newProject("Scheduled work");
  scheduled.projects.push(scheduleProject);
  await seed(scheduled);
  await cardNamed(scheduleProject.name).getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("button", { name: "New task", exact: true }).last().click();
  modal = page.getByRole("dialog", { name: "New task", exact: true });
  await modal.getByRole("textbox", { name: "What needs doing", exact: true }).fill("Prepare report");
  const addSchedule = modal.getByRole("button", { name: "Add due date", exact: true });
  const dateRows = modal.locator(".date-row");
  const today = dateKey();
  await addSchedule.click();
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await modal.getByText("Choose a due date for each row.").waitFor();
  await addSchedule.click();
  await modal.getByRole("button", { name: "Remove due date", exact: true }).last().click();
  assert.equal(await dateRows.count(), 2);
  async function fillSchedule(index, date, start, end) {
    const row = dateRows.nth(index);
    await row.getByRole("button", { name: "Pick a date", exact: true }).click();
    const calendar = page.getByRole("dialog", { name: "Pick a date", exact: true });
    await calendar.locator('input[type="date"]').fill(date);
    await calendar.getByRole("button", { name: "Done", exact: true }).click();
    await row.locator('input[type="time"]').first().fill(start);
    await row.locator('input[type="time"]').last().fill(end);
  }
  const following = addDays(today, 7);
  await fillSchedule(0, today, "09:00", "10:00");
  await fillSchedule(1, today, "09:00", "10:00");
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  await modal.getByText("This date and time are already listed.").waitFor();
  await fillSchedule(1, following, "11:00", "12:00");
  await page.screenshot({ path: output + "/manual-task-dates.png" });
  await modal.getByRole("button", { name: "Save", exact: true }).click();
  const taskChecks = page.getByRole("checkbox", { name: "Mark done Prepare report", exact: true });
  await taskChecks.first().click();
  await waitSave();
  await page.reload();
  await page.locator(".app-shell").waitFor();
  const savedTasks = await readTasks();
  assert.deepEqual(savedTasks.map(({ dueDate, dueTime, endTime, done }) => [dueDate, dueTime, endTime, done]), [
    [today, "09:00", "10:00", true],
    [following, "11:00", "12:00", false],
  ]);
  record("Manual due dates validate and persist independently with start and end times");

  for (const language of ["fa", "en"]) {
    const fa = language === "fa";
    const plan = blank();
    plan.settings.language = language;
    plan.settings.theme = fa ? "light" : "dark";
    plan.settings.calendar = "gregory";
    plan.projects = [newProject("Editorial"), newProject("Social", 1)];
    await seed(plan);
    const names = {
      edit: fa ? "کار جدید" : "New task",
      open: fa ? "باز کردن" : "Open",
      weekly: fa ? "برنامهٔ هفتگی" : "Weekly schedule",
      manual: fa ? "انتخاب تاریخ‌ها" : "Choose dates",
      start: fa ? "تاریخ شروع (شمسی)" : "Start date (Jalali)",
      end: fa ? "تاریخ پایان (شمسی)" : "End date (Jalali)",
      yearEnd: fa ? "تا پایان سال شمسی" : "Until the end of the Jalali year",
      done: fa ? "انجام‌شده" : "Done",
      title: fa ? "چه کاری باید انجام شود؟" : "What needs doing",
      monday: fa ? "دوشنبه" : "Monday",
      wednesday: fa ? "چهارشنبه" : "Wednesday",
      save: fa ? "ذخیره" : "Save",
      nextMonth: fa ? "ماه بعد" : "Next month",
      startTime: fa ? "ساعت شروع" : "Start time",
      endTime: fa ? "ساعت پایان" : "End time",
      remind: fa ? "یادآوری" : "Remind me",
      mark: fa ? "انجام شد" : "Mark done",
    };
    const title = fa ? "زمان‌بندی انتشار" : "Publish weekly";
    await cardNamed("Editorial").getByRole("button", { name: names.open, exact: true }).click();
    await page.getByRole("button", { name: names.edit, exact: true }).last().click();
    const editor = page.getByRole("dialog", { name: names.edit, exact: true });
    await editor.getByRole("textbox", { name: names.title, exact: true }).fill(title);
    await editor.locator(".project-select").click();
    await editor.locator(".project-options label").filter({ hasText: "Social" }).getByRole("checkbox").check();
    await editor.locator(".project-select").click();
    const mode = editor.getByRole("button", { name: names.weekly, exact: true });
    const save = editor.getByRole("button", { name: names.save, exact: true });
    await mode.click();
    assert.equal(await mode.getAttribute("aria-pressed"), "true");
    assert.equal(await save.isEnabled(), false);

    async function chooseDate(label, date) {
      await editor.getByRole("button", { name: label, exact: true }).click();
      const popup = page.getByRole("dialog", { name: label, exact: true });
      await popup.locator('input[type="date"]').fill(date);
      await popup.getByRole("button", { name: names.done, exact: true }).click();
    }
    const previewDates = () => editor.locator(".weekly-preview time").evaluateAll(
      (dates) => dates.map((item) => item.dateTime),
    );
    await chooseDate(names.start, "2026-03-16");
    await editor.getByRole("checkbox", { name: names.wednesday, exact: true }).check();
    await chooseDate(names.end, "2026-03-15");
    await editor.getByText(fa ? "تاریخ پایان باید در همان روز شروع یا بعد از آن باشد." : "The end date must be on or after the start date.").waitFor();
    assert.equal(await save.isEnabled(), false);
    await chooseDate(names.end, "2026-03-17");
    await editor.getByText(fa ? "هیچ‌یک از روزهای انتخاب‌شده در این بازه قرار ندارد." : "No selected weekday falls within this range.").waitFor();
    assert.equal(await save.isEnabled(), false);

    await editor.getByRole("button", { name: names.yearEnd, exact: true }).click();
    assert.deepEqual(await previewDates(), ["2026-03-18"]);
    await editor.getByRole("button", { name: names.end, exact: true }).click();
    const calendar = page.getByRole("dialog", { name: names.end, exact: true });
    await calendar.getByRole("heading", { name: fa ? /(?=.*اسفند)(?=.*۱۴۰۴)/ : /Esfand.*1404/ }).waitFor();
    await calendar.getByRole("button", { name: names.nextMonth, exact: true }).click();
    await calendar.getByRole("heading", { name: fa ? /(?=.*فروردین)(?=.*۱۴۰۵)/ : /Farvardin.*1405/ }).waitFor();
    await calendar.locator('[data-date="2026-03-25"]').click();
    await editor.getByRole("checkbox", { name: names.monday, exact: true }).check();
    const expected = ["2026-03-16", "2026-03-18", "2026-03-23", "2026-03-25"];
    assert.deepEqual(await previewDates(), expected);
    assert.equal((await readTasks()).length, 0);

    if (!fa) {
      await chooseDate(names.end, "2028-03-20");
      assert.equal((await previewDates()).length, 120);
      await editor.getByRole("button", { name: "Later dates", exact: true }).click();
      assert.ok((await previewDates())[0] > "2027-01-01");
      await editor.getByRole("button", { name: "Earlier dates", exact: true }).click();
      assert.equal((await previewDates())[0], expected[0]);
      await chooseDate(names.end, expected.at(-1));
    }
    await editor.getByRole("button", { name: names.manual, exact: true }).click();
    await mode.click();
    assert.deepEqual(await previewDates(), expected);
    await editor.getByLabel(names.startTime, { exact: true }).fill("11:30");
    await editor.getByLabel(names.endTime, { exact: true }).fill("12:45");
    await editor.getByText(names.remind, { exact: true }).locator("..").locator("select").selectOption("custom");
    await editor.locator(".weekly-preview").scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${output}/weekly-schedule-${language}.png` });
    await save.click();
    await editor.waitFor({ state: "hidden" });
    await waitSave();
    const planned = await readTasks();
    assert.equal(new Set(planned.map((task) => task.id)).size, 8);
    for (const project of plan.projects) {
      const dates = planned.filter((task) => task.projectId === project.id);
      assert.deepEqual(dates.map((task) => task.dueDate), expected);
      assert.ok(dates.every((task) => !task.done && task.repeat === "none" && task.dueTime === "11:30" && task.endTime === "12:45" && task.reminder?.enabled));
    }
    await page.getByRole("checkbox", { name: `${names.mark} ${title}`, exact: true }).first().click();
    await waitSave();
    await page.reload();
    await page.locator(".app-shell").waitFor();
    const reloaded = await readTasks();
    assert.deepEqual(reloaded.map((task) => task.id), planned.map((task) => task.id));
    assert.equal(reloaded.filter((task) => task.done).length, 1);
    record(`Weekly Jalali ${language} schedule previews Nowruz dates and saves independent timed occurrences across projects`);
  }
  await seed(scheduled);

  const profileSettings = async () => {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    const panel = page.getByRole("dialog", { name: "Settings", exact: true });
    await panel.getByRole("button", { name: "Profile", exact: true }).click();
    return panel;
  };
  const profilePanel = await profileSettings();
  await profilePanel.getByLabel("Display name", { exact: true }).fill("Mehdi");
  await profilePanel.getByLabel("Profile photo", { exact: true }).setInputFiles(
    fileURLToPath(new URL("../src-tauri/icons/icon.png", import.meta.url)),
  );
  await profilePanel.locator(".profile-avatar img").waitFor();
  await profilePanel.getByLabel("New app password", { exact: true }).fill("test-password-1");
  await profilePanel.getByLabel("Confirm new app password", { exact: true }).fill("different-password");
  await profilePanel.getByRole("button", { name: "Save profile", exact: true }).click();
  await profilePanel.getByText("The new passwords do not match.").waitFor();
  await profilePanel.getByLabel("Confirm new app password", { exact: true }).fill("test-password-1");
  await profilePanel.getByRole("button", { name: "Save profile", exact: true }).click();
  await profilePanel.getByText("Profile saved", { exact: true }).waitFor();
  await page.screenshot({ path: output + "/profile-settings.png" });
  await profilePanel.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByText("Welcome to Nikayar, Mehdi", { exact: true }).waitFor();
  const headerAvatar = await page.locator(".header-profile .profile-avatar").boundingBox();
  const search = await page.locator(".search-button").boundingBox();
  assert.equal(headerAvatar.width, search.width);
  assert.equal(headerAvatar.height, search.height);
  assert.equal(await page.locator(".header-profile .profile-avatar").evaluate((avatar) => getComputedStyle(avatar).borderRadius), "50%");
  assert.ok(headerAvatar.x + headerAvatar.width <= search.x);

  const verifyUnlock = async (rejected, accepted) => {
    await page.reload();
    await page.getByRole("heading", { name: "Unlock Nikayar", exact: true }).waitFor();
    await page.keyboard.press("Control+k");
    assert.equal(await page.locator(".app-shell, .header-profile, .search-input").count(), 0);
    const password = page.getByLabel("App password", { exact: true });
    await password.fill(rejected);
    await page.getByRole("button", { name: "Unlock", exact: true }).click();
    await page.getByText("The app password is incorrect.", { exact: true }).waitFor();
    assert.equal(await page.locator(".app-shell").count(), 0);
    await password.fill(accepted);
    await page.getByRole("button", { name: "Unlock", exact: true }).click();
    await page.getByText("Welcome to Nikayar, Mehdi", { exact: true }).waitFor();
  };
  if (!native) await verifyUnlock("wrong-password", "test-password-1");
  const changePanel = await profileSettings();
  await changePanel.getByLabel("New app password", { exact: true }).fill("test-password-2");
  await changePanel.getByLabel("Confirm new app password", { exact: true }).fill("test-password-2");
  const currentPassword = changePanel.getByLabel("Current app password", { exact: true });
  await currentPassword.fill("wrong-password");
  await changePanel.getByRole("button", { name: "Save profile", exact: true }).click();
  await changePanel.getByText("The app password is incorrect.", { exact: true }).waitFor();
  await currentPassword.fill("test-password-1");
  await changePanel.getByRole("button", { name: "Save profile", exact: true }).click();
  await changePanel.getByText("Profile saved", { exact: true }).waitFor();
  await changePanel.getByRole("button", { name: "Done", exact: true }).click();
  if (!native) await verifyUnlock("test-password-1", "test-password-2");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "فارسی", exact: true }).click();
  await page.getByRole("dialog", { name: "تنظیمات", exact: true })
    .getByRole("button", { name: "انجام‌شده", exact: true }).click();
  await page.getByText("کاربر Mehdi به نرم‌افزار خوش آمدید", { exact: true }).waitFor();
  const rtlAvatar = await page.locator(".header-profile .profile-avatar").boundingBox();
  const rtlSearch = await page.locator(".search-button").boundingBox();
  assert.ok(rtlSearch.x + rtlSearch.width <= rtlAvatar.x);
  await page.screenshot({ path: output + "/profile-header-rtl.png" });
  record("Local profile saves and shows a round avatar, validates passwords, and changes the app password");
  if (!native) record("Password prompt prevents workspace rendering and rejects the previous or wrong password");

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
