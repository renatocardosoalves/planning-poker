import { DECK, type Card } from "@planning-poker/domain";
import { useId } from "react";
import { cardLabel, texts } from "../i18n/pt-BR.js";
import styles from "./Deck.module.css";

interface Props {
  /** The viewer's own vote, from the server (me.vote). */
  readonly selected: Card | null;
  readonly disabled: boolean;
  /** After the reveal, the deck explains why it is unavailable (FR-016). */
  readonly revealed: boolean;
  readonly onVote: (card: Card) => void;
  readonly onRetract: () => void;
}

/**
 * FR-011, FR-012, R19: native radios give arrow-key navigation, Space to select and an
 * announced checked state, with no custom ARIA. The selection always mirrors the server.
 */
export function Deck({ selected, disabled, revealed, onVote, onRetract }: Props) {
  const id = useId();

  return (
    <div className={styles.deck}>
      <fieldset className={styles.fieldset} disabled={disabled} aria-describedby={`${id}-hint`}>
        <legend className={styles.legend}>{texts.deck.legend}</legend>
        <p id={`${id}-hint`} className="hint">
          {revealed ? texts.deck.revealedHint : texts.deck.hint}
        </p>
        <div className={styles.cards}>
          {DECK.map((card) => {
            const inputId = `${id}-card-${String(card)}`;
            return (
              <div key={String(card)} className={styles.card}>
                <input
                  id={inputId}
                  className={styles.input}
                  type="radio"
                  name={`${id}-card`}
                  value={String(card)}
                  checked={selected === card}
                  onChange={() => {
                    onVote(card);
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
      <button
        type="button"
        className="button"
        onClick={onRetract}
        disabled={disabled || selected === null}
      >
        {texts.deck.retract}
      </button>
    </div>
  );
}
