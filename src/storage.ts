import { invoke, isTauri } from "@tauri-apps/api/core";
import { Workspace, blank, parseWorkspace } from "./domain";
export const native = isTauri();
let revision = 0;
let queue = Promise.resolve();
export let dataDirectory = "Browser preview";
export async function load(): Promise<Workspace> {
  if (native) {
    const result = await invoke<{
      revision: number;
      document: unknown;
      directory: string;
    }>("load_workspace");
    revision = result.revision;
    dataDirectory = result.directory;
    return result.document ? parseWorkspace(result.document) : blank();
  }
  const raw = localStorage.getItem("nikayar-preview");
  return raw ? parseWorkspace(JSON.parse(raw)) : blank();
}
export function persist(document: Workspace): Promise<void> {
  const snapshot = structuredClone(document);
  const work = queue.then(async () => {
    if (native) {
      revision = await invoke<number>("save_workspace", {
        document: snapshot,
        expectedRevision: revision,
      });
    } else {
      localStorage.setItem("nikayar-preview", JSON.stringify(snapshot));
    }
  });
  queue = work.catch(() => {});
  return work;
}
export async function exportFile(
  content: string,
  name: string,
  extension = "json",
) {
  if (native)
    return invoke<boolean>("export_file", { content, name, extension });
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  return true;
}
export async function importFile(): Promise<Workspace | null> {
  if (native) {
    const result = await invoke<unknown>("import_file");
    return result ? parseWorkspace(result) : null;
  }
  return new Promise((resolve, reject) => {
    const file = document.createElement("input");
    file.type = "file";
    file.accept = ".json";
    file.oncancel = () => resolve(null);
    file.onchange = async () => {
      try {
        const f = file.files?.[0];
        if (!f) return resolve(null);
        if (f.size > 32 * 1024 * 1024)
          throw new Error("Backup larger than 32 MB");
        resolve(parseWorkspace(JSON.parse(await f.text())));
      } catch (e) {
        reject(e);
      }
    };
    file.click();
  });
}
export async function notify(title: string, body: string, sound = "chime") {
  if (native) await invoke("notify", { title, body, sound });
}
export async function request(
  url: string,
  method: string,
  token?: string,
  body?: unknown,
): Promise<{ status: number; body: any }> {
  if (native)
    return invoke("sync_request", {
      request: { url, method, token: token || null, body: body ?? null },
    });
  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}
