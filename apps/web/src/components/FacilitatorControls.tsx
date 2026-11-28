import type { RoundView } from "@planning-poker/domain";
import { useId } from "react";
import { texts } from "../i18n/pt-BR.js";
import styles from "./FacilitatorControls.module.css";

interface Props {
  /** The current round, from the server. */
  readonly round: RoundView;
  readonly onReveal: () => void;
  readonly onReset: () => void;
  /** Opens the final-estimate dialog; offered only once the round is revealed (FR-023). */
  readonly onFinalize: () => void;
  readonly onSkip: () => void;
}

/**
 * Facilitator actions for the current story (FR-014, FR-022 to FR-024). "Revelar votos" stays
 * focusable but unavailable, with the reason written next to it, while nobody has voted
 * (FR-015). The round can be restarted and the story skipped at any time.
 */
export function FacilitatorControls({ round, onReveal, onReset, onFinalize, onSkip }: Props) {
  const id = useId();
  const voting = round.status === "voting";
  const canReveal = voting && round.votedCount > 0;

  return (
    <section className={styles.controls} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{texts.facilitator.heading}</h2>
      {voting && <p className="hint">{texts.facilitator.votedCount(round.votedCount)}</p>}
      <div className={styles.actions}>
        {voting ? (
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
        ) : (
          <button type="button" className="button button-primary" onClick={onFinalize}>
            {texts.facilitator.finalize}
          </button>
        )}
        <button type="button" className="button" onClick={onReset}>
          {texts.facilitator.reset}
        </button>
        <button type="button" className="button" onClick={onSkip}>
          {texts.facilitator.skip}
        </button>
      </div>
      {voting && !canReveal && (
        <p id={`${id}-reason`} className="hint">
          {texts.facilitator.revealUnavailable}
        </p>
      )}
    </section>
  );
}
