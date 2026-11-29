import { DECK, type Card } from "@planning-poker/domain";
import { useId, useLayoutEffect, useRef } from "react";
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
  const hintRef = useRef<HTMLParagraphElement>(null);
  /** Whether the keyboard focus is somewhere in the deck (cards or the retract button). */
  const hasFocus = useRef(false);
  const canRetract = !disabled && selected !== null;

  // FR-035: the reveal disables the cards, and a disabled card drops the focus to the page.
  // The focus goes to the hint instead, which says why the cards are no longer available.
  useLayoutEffect(() => {
    const active = document.activeElement;
    // Browsers move the focus off a control that turns disabled either now or a bit later.
    const lost = active === null || active === document.body || active.matches(":disabled");
    if (disabled && lost && hasFocus.current) hintRef.current?.focus();
  }, [disabled]);

  return (
    <div
      className={styles.deck}
      onFocus={() => {
        hasFocus.current = true;
      }}
      onBlur={(event) => {
        // A null relatedTarget is a disabled card losing the focus (or the window's blur).
        if (event.relatedTarget !== null) hasFocus.current = false;
      }}
    >
      <fieldset className={styles.fieldset} disabled={disabled} aria-describedby={`${id}-hint`}>
        <legend className={styles.legend}>{texts.deck.legend}</legend>
        <p id={`${id}-hint`} ref={hintRef} className="hint" tabIndex={-1}>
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
      {/* aria-disabled, not disabled: retracting must not take the focus away (FR-035). */}
      <button
        type="button"
        className="button"
        aria-disabled={!canRetract}
        onClick={() => {
          if (canRetract) onRetract();
        }}
      >
        {texts.deck.retract}
      </button>
    </div>
  );
}
