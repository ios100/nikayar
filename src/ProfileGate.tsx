import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import App from "./App";
import { Field } from "./components";
import { translator } from "./i18n";
import { wrongPassword } from "./Profile";
import { loadProfile, Profile, unlockProfile } from "./profileStore";

export default function ProfileGate() {
  const [profile, setProfile] = useState<Profile | null>();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const language =
    localStorage.getItem("nikayar-language") === "en" ? "en" : "fa";
  const t = translator(language);
  const initialize = () => {
    setError("");
    void loadProfile()
      .then(setProfile)
      .catch(() => setError(t("profileLoadError")));
  };
  useEffect(initialize, []);

  if (profile) return <App profile={profile} onProfileChange={setProfile} />;
  return (
    <main
      className="loading-screen profile-gate"
      lang={language}
      dir={language === "fa" ? "rtl" : "ltr"}
    >
      {profile === null ? (
        <form
          className="profile-lock"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!password || busy) return;
            setBusy(true);
            setError("");
            try {
              setProfile(await unlockProfile(password));
              setPassword("");
            } catch (reason) {
              setError(
                t(
                  wrongPassword(reason)
                    ? "wrongAppPassword"
                    : "profileLoadError",
                ),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <span className="profile-lock-icon">
            <LockKeyhole size={26} />
          </span>
          <h1>{t("unlockApp")}</h1>
          <p className="muted">{t("unlockHelp")}</p>
          <Field label={t("profilePassword")}>
            <input
              type="password"
              autoComplete="current-password"
              maxLength={256}
              autoFocus
              required
              value={password}
              aria-invalid={!!error}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          {error && (
            <p className="profile-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="button primary" disabled={busy}>
            {t("unlockButton")}
          </button>
        </form>
      ) : (
        <>
          <div className="loading-mark">✓</div>
          <h1>{t("brand")}</h1>
          {error && (
            <>
              <p role="alert">{error}</p>
              <button className="button secondary" onClick={initialize}>
                {t("retryProfile")}
              </button>
            </>
          )}
        </>
      )}
    </main>
  );
}
