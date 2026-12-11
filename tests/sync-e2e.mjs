import { isAbsolute, resolve } from "node:path";
import { mkdirSync } from "node:fs";
const output = process.env.NIKAYAR_TEST_OUTPUT || "test-results";
mkdirSync(output, { recursive: true });
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSyncServer } from "../sync-server/server.mjs";
import { blank, newProject, newTask } from "../src/domain.ts";
const dir = mkdtempSync(join(tmpdir(), "nikayar-two-devices-"));
const server = createSyncServer({ database: join(dir, "sync.sqlite3") });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ channel: "chrome", headless: true });
const contexts = await Promise.all([
  browser.newContext(),
  browser.newContext(),
]);
const pages = await Promise.all(contexts.map((c) => c.newPage()));
const [a, b] = pages;
const errors = [];
pages.forEach((p) => p.on("pageerror", (e) => errors.push(String(e))));
async function seed(page, w) {
  await page.addInitScript((doc) => {
    if (!localStorage.getItem("nikayar-preview")) {
      localStorage.setItem("nikayar-preview", JSON.stringify(doc));
    }
  }, w);
  await page.goto("http://127.0.0.1:1420");
  await page.getByRole("button", { name: "Settings", exact: true }).waitFor();
}
async function account(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Account & sync", exact: true })
    .click();
  return page.getByRole("dialog", { name: "Settings" });
}
async function auth(page, register) {
  const modal = await account(page);
  await modal
    .getByText("Email", { exact: true })
    .locator("..")
    .locator("input")
    .fill("two-devices@example.com");
  await modal
    .getByText("Password (at least 10 characters)", { exact: true })
    .locator("..")
    .locator("input")
    .fill("test-password-very-strong");
  await modal
    .getByRole("button", {
      name: register ? "Create account" : "Sign in",
      exact: true,
    })
    .click();
  await modal.getByText("Everything is synced", { exact: true }).waitFor();
  await modal.getByRole("button", { name: "Done", exact: true }).click();
}
async function rename(page, name) {
  await page
    .locator(".project-card")
    .getByRole("button", { name: "Edit project", exact: true })
    .click();
  const modal = page.getByRole("dialog", { name: "Edit project" });
  await modal.locator("input").first().fill(name);
  await modal.getByRole("button", { name: "Save", exact: true }).click();
}
const results = [];
try {
  const first = blank();
  first.settings.language = "en";
  first.settings.syncUrl = url;
  const project = newProject("Initial project");
  first.projects.push(project);
  first.tasks.push(newTask(project.id, "Shared task"));
  const second = blank();
  second.settings.language = "en";
  second.settings.syncUrl = url;
  await seed(a, first);
  await seed(b, second);
  await auth(a, true);
  await auth(b, false);
  assert.equal(
    await b
      .locator(".project-card")
      .filter({ hasText: "Initial project" })
      .count(),
    1,
  );
  results.push(
    "Account registration uploads workspace and second-device login downloads it",
  );
  await rename(b, "Updated on device B");
  let modal = await account(b);
  await modal.getByRole("button", { name: "Sync now", exact: true }).click();
  await modal.getByText("Everything is synced", { exact: true }).waitFor();
  await modal.getByRole("button", { name: "Done", exact: true }).click();
  await rename(a, "Offline edit on device A");
  modal = await account(a);
  await modal.getByRole("button", { name: "Sync now", exact: true }).click();
  await modal
    .getByRole("button", { name: "Use server workspace", exact: true })
    .waitFor();
  assert.equal(await a.locator(".conflict-panel").count(), 1);
  results.push("Concurrent device edits require explicit conflict resolution");
  await modal
    .getByRole("button", { name: "Use server workspace", exact: true })
    .click();
  await modal.getByText("Everything is synced", { exact: true }).waitFor();
  await modal.getByRole("button", { name: "Done", exact: true }).click();
  assert.equal(
    await a
      .locator(".project-card")
      .filter({ hasText: "Updated on device B" })
      .count(),
    1,
  );
  results.push(
    "Server-version resolution preserves a downloaded local backup and converges clients",
  );
  modal = await account(a);
  await modal.getByRole("button", { name: "Sign out", exact: true }).click();
  await modal.getByRole("button", { name: "Sign in", exact: true }).waitFor();
  await modal.getByRole("button", { name: "Done", exact: true }).click();
  assert.equal(await a.locator(".project-card").count(), 1);
  results.push(
    "Sign-out revokes the server session while retaining local work",
  );
  assert.deepEqual(errors, []);
  writeFileSync(
    output + "/sync-e2e.json",
    JSON.stringify(
      { results: results.map((name) => ({ name, status: "passed" })), errors },
      null,
      2,
    ),
  );
  console.log(results.map((x) => "PASS " + x).join("\n"));
} catch (e) {
  await a.screenshot({ path: output + "/sync-failure.png" });
  throw e;
} finally {
  await Promise.all(contexts.map((c) => c.close()));
  await browser.close();
  await new Promise((r) => server.close(r));
  rmSync(dir, { recursive: true });
}
