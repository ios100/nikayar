import { invoke } from "@tauri-apps/api/core";
import { native } from "./storage";

export type Profile = {
  name: string;
  photo: string | null;
  hasPassword: boolean;
};

type ProfileUpdate = Omit<Profile, "hasPassword"> & {
  currentPassword: string;
  newPassword: string;
};

type PreviewProfile = Omit<Profile, "hasPassword"> & {
  credential?: { salt: number[]; digest: number[] };
};

const previewKey = "nikayar-preview-profile";
let previewUnlocked = false;

function readPreview(): PreviewProfile {
  const saved = localStorage.getItem(previewKey);
  return saved ? JSON.parse(saved) : { name: "", photo: null };
}

function publicProfile({ name, photo, credential }: PreviewProfile): Profile {
  return { name, photo, hasPassword: !!credential };
}

async function passwordDigest(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600_000 },
    key,
    256,
  );
  return new Uint8Array(bits);
}

async function verifyPreview(profile: PreviewProfile, password: string) {
  if (!profile.credential) return true;
  const { salt, digest } = profile.credential;
  const candidate = await passwordDigest(password, Uint8Array.from(salt));
  return (
    digest.length === candidate.length &&
    candidate.reduce(
      (difference, value, index) => difference | (value ^ digest[index]),
      0,
    ) === 0
  );
}

export async function loadProfile(): Promise<Profile | null> {
  if (native) return invoke("load_profile");
  const saved = readPreview();
  return saved.credential && !previewUnlocked ? null : publicProfile(saved);
}

export async function unlockProfile(password: string): Promise<Profile> {
  if (native) return invoke("unlock_profile", { password });
  const saved = readPreview();
  if (!(await verifyPreview(saved, password)))
    throw new Error("wrong_password");
  previewUnlocked = true;
  return publicProfile(saved);
}

export async function saveProfile(update: ProfileUpdate): Promise<Profile> {
  if (native) return invoke("save_profile", { update });
  const saved = readPreview();
  if (saved.credential && !previewUnlocked) throw new Error("locked");
  let credential = saved.credential;
  if (update.newPassword) {
    if (!(await verifyPreview(saved, update.currentPassword)))
      throw new Error("wrong_password");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    credential = {
      salt: Array.from(salt),
      digest: Array.from(await passwordDigest(update.newPassword, salt)),
    };
  }
  const changed = { name: update.name.trim(), photo: update.photo, credential };
  localStorage.setItem(previewKey, JSON.stringify(changed));
  previewUnlocked = true;
  return publicProfile(changed);
}
