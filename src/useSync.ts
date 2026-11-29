import { useEffect, useRef, useState } from "react";
import { Workspace, parseWorkspace } from "./domain";
import { request, exportFile } from "./storage";
const signature = (w: Workspace) =>
  JSON.stringify({
    ...w,
    updatedAt: "",
    settings: { ...w.settings, syncUrl: "" },
  });
export function useSync(
  workspace: Workspace | null,
  replace: (w: Workspace) => void,
  onError: (s: string) => void,
) {
  const [account, setAccount] = useState<{
    email: string;
    token: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState<{
    revision: number;
    document: Workspace;
  } | null>(null);
  const base = useRef<{ revision: number; signature: string } | null>(null);
  const current = useRef(workspace);
  current.current = workspace;
  const accountRef = useRef(account);
  accountRef.current = account;
  const lock = useRef(false);
  const server = () => current.current!.settings.syncUrl.replace(/\/+$/, "");
  const remember = (revision: number, w: Workspace) => {
    base.current = { revision, signature: signature(w) };
    localStorage.setItem(
      "nikayar-sync:" + server() + ":" + accountRef.current?.email,
      JSON.stringify(base.current),
    );
  };
  const sync = async (choice?: "local" | "remote") => {
    if (lock.current || !accountRef.current || !current.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const w = structuredClone(current.current);
      const r = await request(
        server() + "/v1/workspace",
        "GET",
        accountRef.current.token,
      );
      if (r.status !== 200) throw new Error(r.body.error || "Sync failed");
      const remote = r.body.document ? parseWorkspace(r.body.document) : null;
      const revision = r.body.revision as number;
      const localSig = signature(w);
      const remoteSig = remote ? signature(remote) : "";
      if (choice && remote) {
        const backedUp = await exportFile(
          JSON.stringify(w, null, 2),
          "nikayar-before-sync-" + Date.now() + ".json",
        );
        if (!backedUp) return;
      }
      if (choice === "remote" && remote) {
        const updated = {
          ...remote,
          settings: { ...remote.settings, syncUrl: w.settings.syncUrl },
        };
        replace(updated);
        remember(revision, updated);
        setConflict(null);
        setMessage("synced");
        return;
      }
      if (remote && localSig === remoteSig) {
        remember(revision, w);
        setConflict(null);
        setMessage("synced");
        return;
      }
      const localEmpty = w.projects.length === 0 && w.tasks.length === 0;
      const localChanged = !base.current || base.current.signature !== localSig;
      const remoteChanged = !base.current || base.current.revision !== revision;
      if (
        remote &&
        choice !== "local" &&
        localChanged &&
        remoteChanged &&
        !localEmpty
      ) {
        setConflict({ revision, document: remote });
        setMessage("syncConflict");
        return;
      }
      if (
        remote &&
        choice !== "local" &&
        (!localChanged || localEmpty) &&
        remoteChanged
      ) {
        const updated = {
          ...remote,
          settings: { ...remote.settings, syncUrl: w.settings.syncUrl },
        };
        replace(updated);
        remember(revision, updated);
        setMessage("synced");
        return;
      }
      const upload = await request(
        server() + "/v1/workspace",
        "PUT",
        accountRef.current.token,
        { expectedRevision: revision, document: w },
      );
      if (upload.status === 409) {
        setMessage("syncConflict");
        return;
      }
      if (upload.status !== 200)
        throw new Error(upload.body.error || "Sync failed");
      remember(upload.body.revision, w);
      setConflict(null);
      setMessage("synced");
    } catch (e) {
      setMessage("connectionFailed");
      onError(String(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const login = async (email: string, password: string, register = false) => {
    setBusy(true);
    try {
      const r = await request(
        server() + (register ? "/v1/register" : "/v1/login"),
        "POST",
        undefined,
        { email, password },
      );
      if (r.status !== 200 && r.status !== 201)
        throw new Error(r.body.error || "Sign in failed");
      const next = { email: r.body.email, token: r.body.token };
      accountRef.current = next;
      setAccount(next);
      const remembered = localStorage.getItem(
        "nikayar-sync:" + server() + ":" + next.email,
      );
      base.current = remembered ? JSON.parse(remembered) : null;
      await sync();
    } catch (e) {
      onError(String(e));
    } finally {
      setBusy(false);
    }
  };
  const logout = async () => {
    const a = accountRef.current;
    if (a) {
      try {
        await request(server() + "/v1/logout", "POST", a.token);
      } catch {}
    }
    setAccount(null);
    accountRef.current = null;
    base.current = null;
    setConflict(null);
    setMessage("");
  };
  useEffect(() => {
    const timer = setInterval(() => {
      if (accountRef.current && !conflict) void sync();
    }, 60000);
    return () => clearInterval(timer);
  }, [conflict]);
  return { account, busy, message, conflict, login, logout, sync };
}
