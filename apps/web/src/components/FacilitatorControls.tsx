import { useId } from "react";
import { texts } from "../i18n/pt-BR.js";
import styles from "./FacilitatorControls.module.css";

interface Props {
  /** Number of votes in the current round, from the server. */
  readonly votedCount: number;
  readonly onReveal: () => void;
}

/**
 * Facilitator actions for the open round (FR-014). "Revelar votos" stays focusable but
 * unavailable, with the reason written next to it, while nobody has voted (FR-015).
 */
export function FacilitatorControls({ votedCount, onReveal }: Props) {
  const id = useId();
  const canReveal = votedCount > 0;

  return (
    <section className={styles.controls} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{texts.facilitator.heading}</h2>
      <p className="hint">{texts.facilitator.votedCount(votedCount)}</p>
      <button
        type="button"
        className="button button-primary"
        aria-disabled={!canReveal}
        aria-describedby={canReveal ? undefined : `${id}-reason`}
        onClick={() => {
          if (canReveal) onReveal();
        }}
      >
        {texts.facilitator.reveal}
      </button>
      {!canReveal && (
        <p id={`${id}-reason`} className="hint">
          {texts.facilitator.revealUnavailable}
        </p>
      )}
    </section>
  );
}
