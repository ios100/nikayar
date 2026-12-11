import { useState } from "react";
import { UserRound } from "lucide-react";
import { Field } from "./components";
import { T } from "./i18n";
import { Profile, saveProfile } from "./profileStore";

export function ProfileAvatar({ photo }: { photo: string | null }) {
  return (
    <span className="profile-avatar round" aria-hidden="true">
      {photo ? <img src={photo} alt="" /> : <UserRound size={22} />}
    </span>
  );
}

async function profilePhoto(file: File): Promise<string> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw new Error("Invalid image");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 160;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image conversion unavailable");
    const side = Math.min(image.width, image.height);
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      160,
      160,
    );
    return canvas.toDataURL("image/jpeg", 0.9);
  } finally {
    image.close();
  }
}

export const wrongPassword = (error: unknown) =>
  (error instanceof Error ? error.message : error) === "wrong_password";

export function ProfileSettings({
  profile,
  onChange,
  t,
}: {
  profile: Profile;
  onChange: (profile: Profile) => void;
  t: T;
}) {
  const [name, setName] = useState(profile.name);
  const [photo, setPhoto] = useState(profile.photo);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit() {
    setError("");
    setSaved(false);
    if (newPassword !== confirmation) {
      setError(t("passwordMismatch"));
      return;
    }
    if (newPassword && !newPassword.trim()) {
      setError(t("passwordInvalid"));
      return;
    }
    setSaving(true);
    try {
      const updated = await saveProfile({
        name,
        photo,
        currentPassword,
        newPassword,
      });
      onChange(updated);
      setName(updated.name);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmation("");
      setSaved(true);
    } catch (reason) {
      setError(t(wrongPassword(reason) ? "wrongAppPassword" : "profileError"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <h3 className="section-label">{t("profile")}</h3>
      <div className="settings-group">
        <form
          className="profile-form"
          onChange={() => setSaved(false)}
          onSubmit={(event) => {
            event.preventDefault();
            if (!saving && !loadingPhoto) void submit();
          }}
        >
          <p className="muted">{t("profileHelp")}</p>
          <Field label={t("profileName")}>
            <input
              autoComplete="nickname"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <div className="profile-photo-picker">
            <ProfileAvatar photo={photo} />
            <label className="button secondary">
              {t("chooseProfilePhoto")}
              <input
                type="file"
                aria-label={t("profilePhoto")}
                accept="image/jpeg,image/png,image/webp"
                disabled={saving || loadingPhoto}
                onChange={async (event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (!file) return;
                  setError("");
                  setLoadingPhoto(true);
                  try {
                    setPhoto(await profilePhoto(file));
                  } catch {
                    setError(t("photoError"));
                  } finally {
                    setLoadingPhoto(false);
                  }
                }}
              />
            </label>
            {photo && (
              <button
                className="button secondary"
                type="button"
                disabled={saving || loadingPhoto}
                onClick={() => {
                  setPhoto(null);
                  setSaved(false);
                }}
              >
                {t("removeProfilePhoto")}
              </button>
            )}
          </div>
          <div className="form-grid">
            <Field label={t("newAppPassword")}>
              <input
                type="password"
                autoComplete="new-password"
                maxLength={256}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </Field>
            <Field label={t("confirmAppPassword")}>
              <input
                type="password"
                autoComplete="new-password"
                maxLength={256}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </Field>
          </div>
          {profile.hasPassword && newPassword && (
            <Field label={t("currentAppPassword")}>
              <input
                type="password"
                autoComplete="current-password"
                maxLength={256}
                value={currentPassword}
                required
                onChange={(event) => setCurrentPassword(event.target.value)}
              />
            </Field>
          )}
          {error && (
            <p className="profile-error" role="alert">
              {error}
            </p>
          )}
          <div className="profile-save">
            <button
              type="submit"
              className="button primary"
              disabled={saving || loadingPhoto}
            >
              {t("saveProfile")}
            </button>
            {saved && <span role="status">{t("profileSaved")}</span>}
          </div>
        </form>
      </div>
    </>
  );
}
