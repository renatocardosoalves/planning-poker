import {
  validateStoryInput,
  type ErrorCode,
  type StoryDetailsView,
  type StoryInput,
} from "@planning-poker/domain";
import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { errorMessages, texts } from "../i18n/pt-BR.js";
import styles from "./StoryForm.module.css";

interface Props {
  /** Sends the story; resolves with the server error, or null when it was accepted. */
  readonly onSubmit: (input: StoryInput) => Promise<ErrorCode | null>;
  /** Edit mode (FR-009): the story's current values; the title field gets the focus. */
  readonly initial?: StoryDetailsView;
  /** Edit mode only: leaves without saving. */
  readonly onCancel?: () => void;
}

/**
 * FR-008, FR-009: the facilitator registers a story, or edits a pending or current one. The
 * same rules as the server's are checked before sending.
 */
export function StoryForm({ onSubmit, initial, onCancel }: Props) {
  const id = useId();
  const editing = initial !== undefined;
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [link, setLink] = useState(initial?.link ?? "");

  useEffect(() => {
    if (editing) titleRef.current?.focus();
  }, [editing]);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const input: StoryInput = { title, description, link };
    const valid = validateStoryInput(input);
    if (!valid.ok) {
      setError(valid.error);
      return;
    }
    setSending(true);
    const refused = await onSubmit(valid.value);
    setSending(false);
    setError(refused);
    if (refused === null && !editing) {
      setTitle("");
      setDescription("");
      setLink("");
    }
  }

  const errorId = `${id}-error`;
  const describe = (hintId: string, invalid: boolean) =>
    invalid ? `${hintId} ${errorId}` : hintId;
  const titleInvalid = error === "INVALID_STORY" || error === "STORY_LIMIT";
  const linkInvalid = error === "INVALID_LINK";

  return (
    <form
      className={styles.form}
      aria-labelledby={`${id}-heading`}
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <h2 id={`${id}-heading`}>{editing ? texts.story.editHeading : texts.story.formHeading}</h2>
      <div className="field">
        <label htmlFor={`${id}-title`}>{texts.story.titleLabel}</label>
        <input
          id={`${id}-title`}
          ref={titleRef}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          aria-invalid={titleInvalid}
          aria-describedby={describe(`${id}-title-hint`, titleInvalid)}
        />
        <p id={`${id}-title-hint`} className="hint">
          {texts.story.titleHint}
        </p>
      </div>
      <div className="field">
        <label htmlFor={`${id}-description`}>{texts.story.descriptionLabel}</label>
        <textarea
          id={`${id}-description`}
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
          }}
          aria-describedby={`${id}-description-hint`}
        />
        <p id={`${id}-description-hint`} className="hint">
          {texts.story.descriptionHint}
        </p>
      </div>
      <div className="field">
        <label htmlFor={`${id}-link`}>{texts.story.linkInputLabel}</label>
        <input
          id={`${id}-link`}
          type="url"
          inputMode="url"
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
          }}
          aria-invalid={linkInvalid}
          aria-describedby={describe(`${id}-link-hint`, linkInvalid)}
        />
        <p id={`${id}-link-hint`} className="hint">
          {texts.story.linkHint}
        </p>
      </div>
      {error !== null && (
        <p id={errorId} className="error-text" role="alert">
          {errorMessages[error]}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className="button button-primary" disabled={sending}>
          {editing ? texts.story.save : texts.story.submit}
        </button>
        {onCancel !== undefined && (
          <button type="button" className="button" onClick={onCancel}>
            {texts.story.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
