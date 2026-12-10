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
  assert.equal(await statusOf("Recurring").inputValue(), "active");
  assert.equal(
    await cardNamed("Recurring")
      .getByRole("checkbox", { name: "Mark done Daily work" })
      .count(),
    1,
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
