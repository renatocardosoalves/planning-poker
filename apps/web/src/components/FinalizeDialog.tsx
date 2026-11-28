import { DECK, isNumericCard, type NumericCard } from "@planning-poker/domain";
import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { cardLabel, texts } from "../i18n/pt-BR.js";
import styles from "./FinalizeDialog.module.css";

const NUMERIC_CARDS: readonly NumericCard[] = DECK.filter(isNumericCard);

interface Props {
  /** consensus ?? nearest card to the average, computed by the server; null without one. */
  readonly suggestedEstimate: NumericCard | null;
  readonly onFinalize: (estimate: NumericCard) => void;
  readonly onReset: () => void;
  readonly onSkip: () => void;
  /** Called when the dialog closes for any reason (Escape, "Cancelar" or an action). */
  readonly onClose: () => void;
}

/**
 * FR-023, FR-024 and User Story 3, scenarios 2 to 4: the facilitator picks the final estimate
 * among the numeric cards, with the server's suggestion pre-selected. A native modal <dialog>
 * traps focus and closes with Escape; focus goes back to where it was when it closes.
 */
export function FinalizeDialog({ suggestedEstimate, onFinalize, onReset, onSkip, onClose }: Props) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [estimate, setEstimate] = useState<NumericCard | null>(suggestedEstimate);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (estimate === null) {
      setMissing(true);
      return;
    }
    onFinalize(estimate);
    onClose();
  }

  function run(action: () => void): void {
    action();
    onClose();
  }

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={`${id}-heading`}
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate>
        <h2 id={`${id}-heading`}>{texts.finalize.heading}</h2>
        <fieldset
          className={styles.fieldset}
          aria-describedby={missing ? `${hintId} ${errorId}` : hintId}
        >
          <legend className={styles.legend}>{texts.finalize.legend}</legend>
          <p id={hintId} className="hint">
            {suggestedEstimate === null
              ? texts.finalize.noSuggestion
              : `${texts.finalize.suggested(suggestedEstimate)} ${texts.finalize.hint}`}
          </p>
          <div className={styles.cards}>
            {NUMERIC_CARDS.map((card) => {
              const inputId = `${id}-card-${String(card)}`;
              return (
                <div key={card} className={styles.card}>
                  <input
                    id={inputId}
                    className={styles.input}
                    type="radio"
                    name={`${id}-estimate`}
                    value={String(card)}
                    checked={estimate === card}
                    onChange={() => {
                      setEstimate(card);
                      setMissing(false);
                    }}
                    aria-label={cardLabel(card)}
                  />
                  <label htmlFor={inputId} className={styles.face} aria-hidden="true">
                    {String(card)}
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>
        {missing && (
          <p id={errorId} className="error-text" role="alert">
            {texts.finalize.chooseCard}
          </p>
        )}
        <div className={styles.actions}>
          <button type="submit" className="button button-primary">
            {texts.finalize.submit}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              run(onReset);
            }}
          >
            {texts.finalize.reset}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              run(onSkip);
            }}
          >
            {texts.finalize.skip}
          </button>
          <button type="button" className="button" onClick={onClose}>
            {texts.finalize.cancel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
