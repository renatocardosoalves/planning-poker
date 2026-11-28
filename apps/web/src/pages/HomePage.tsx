import { validateDisplayName } from "@planning-poker/domain";
import { useId, useState, type SubmitEvent } from "react";
import { navigate } from "../routing.js";
import { errorMessages, texts } from "../i18n/pt-BR.js";
import { saveToken } from "../realtime/identity.js";
import { request } from "../realtime/socket.js";
import styles from "./HomePage.module.css";

/** FR-001: anyone creates a room by giving only a display name. */
export function HomePage() {
  const nameId = useId();
  const hintId = `${nameId}-hint`;
  const errorId = `${nameId}-error`;
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function createRoom(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const valid = validateDisplayName(name);
    if (!valid.ok) {
      setError(errorMessages[valid.error]);
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const ack = await request("room:create", { displayName: valid.value });
      if (!ack.ok) {
        setError(errorMessages[ack.error]);
        return;
      }
      saveToken(ack.roomId, ack.token);
      navigate(`/r/${ack.roomId}`);
    } catch {
      setError(texts.genericError);
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="page">
      <h1>{texts.home.title}</h1>
      <p>{texts.home.intro}</p>
      <form className={styles.form} onSubmit={(event) => void createRoom(event)} noValidate>
        <div className="field">
          <label htmlFor={nameId}>{texts.home.nameLabel}</label>
          <input
            id={nameId}
            name="displayName"
            autoComplete="nickname"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
            aria-invalid={error !== null}
            aria-describedby={error === null ? hintId : `${hintId} ${errorId}`}
          />
          <p id={hintId} className="hint">
            {texts.home.nameHint}
          </p>
          {error !== null && (
            <p id={errorId} className="error-text" role="alert">
              {error}
            </p>
          )}
        </div>
        <button type="submit" className="button button-primary" disabled={creating}>
          {creating ? texts.home.creating : texts.home.createRoom}
        </button>
      </form>
    </main>
  );
}
