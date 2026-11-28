import type {
  ErrorCode,
  StoryDetailsView,
  StoryId,
  StoryInput,
  StoryView,
} from "@planning-poker/domain";
import { useId, useRef, useState } from "react";
import { texts } from "../i18n/pt-BR.js";
import { classNames } from "../styles/class-names.js";
import { StoryForm } from "./StoryForm.js";
import styles from "./StoryQueue.module.css";

interface Props {
  readonly stories: readonly StoryView[];
  readonly isFacilitator: boolean;
  /** Fetches description and link with story:get; null when it was refused. */
  readonly onLoadDetails: (storyId: StoryId) => Promise<StoryDetailsView | null>;
  readonly onUpdate: (storyId: StoryId, input: StoryInput) => Promise<ErrorCode | null>;
  readonly onRemove: (story: StoryView) => void;
}

function statusText(story: StoryView): string {
  switch (story.status) {
    case "pending":
      return texts.queue.pending;
    case "current":
      return texts.queue.current;
    case "estimated":
      return story.finalEstimate === null
        ? texts.queue.skipped
        : texts.queue.estimated(story.finalEstimate);
    case "skipped":
      return texts.queue.skipped;
  }
}

/**
 * FR-009, FR-025: every story in registration order with its state written as text. The
 * facilitator edits or removes pending stories; the list itself never carries descriptions,
 * so editing fetches them first (story:get).
 */
export function StoryQueue({ stories, isFacilitator, onLoadDetails, onUpdate, onRemove }: Props) {
  const id = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const [editing, setEditing] = useState<StoryDetailsView | null>(null);

  async function startEditing(storyId: StoryId): Promise<void> {
    const details = await onLoadDetails(storyId);
    if (details !== null) setEditing(details);
  }

  /** Leaves edit mode and gives the focus back to the story's "Editar" button. */
  function stopEditing(storyId: StoryId): void {
    setEditing(null);
    requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLButtonElement>(`[data-edit-story="${CSS.escape(storyId)}"]`)
        ?.focus();
    });
  }

  async function save(storyId: StoryId, input: StoryInput): Promise<ErrorCode | null> {
    const error = await onUpdate(storyId, input);
    if (error === null) stopEditing(storyId);
    return error;
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{texts.queue.heading(stories.length)}</h2>
      {stories.length === 0 ? (
        <p className="hint">{texts.queue.empty}</p>
      ) : (
        <ol ref={listRef} className={styles.list}>
          {stories.map((story) => (
            <li
              key={story.id}
              className={classNames(styles.item, story.status === "current" && styles.current)}
              data-story-id={story.id}
            >
              <span className={styles.title}>{story.title}</span>
              <span className={styles.status} data-story-status={story.status}>
                {statusText(story)}
              </span>
              {isFacilitator && story.status === "pending" && (
                <span className={styles.actions}>
                  <button
                    type="button"
                    className="button"
                    data-edit-story={story.id}
                    aria-label={texts.queue.editLabel(story.title)}
                    aria-expanded={editing?.id === story.id}
                    onClick={() => void startEditing(story.id)}
                  >
                    {texts.queue.edit}
                  </button>
                  <button
                    type="button"
                    className="button"
                    aria-label={texts.queue.removeLabel(story.title)}
                    onClick={() => {
                      onRemove(story);
                    }}
                  >
                    {texts.queue.remove}
                  </button>
                </span>
              )}
              {editing?.id === story.id && (
                <div className={styles.editor}>
                  <StoryForm
                    initial={editing}
                    onSubmit={(input) => save(story.id, input)}
                    onCancel={() => {
                      stopEditing(story.id);
                    }}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
