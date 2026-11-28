import type { RoundView } from "@planning-poker/domain";
import { useEffect, useId, useRef, useState } from "react";
import { texts } from "../i18n/pt-BR.js";
import styles from "./FacilitatorControls.module.css";

interface Props {
  /** The current round, from the server; null when no story is being estimated. */
  readonly round: RoundView | null;
  readonly onReveal: () => void;
  readonly onReset: () => void;
  /** Opens the final-estimate dialog; offered only once the round is revealed (FR-023). */
  readonly onFinalize: () => void;
  readonly onSkip: () => void;
  /** Ends the session for good, after the confirmation (FR-028). */
  readonly onEndSession: () => void;
}

/**
 * Facilitator actions (FR-014, FR-022 to FR-024, FR-028). "Revelar votos" stays focusable but
 * unavailable, with the reason written next to it, while nobody has voted (FR-015). The round
 * can be restarted and the story skipped at any time, and the session can always be ended,
 * also when no story is pending.
 */
export function FacilitatorControls({
  round,
  onReveal,
  onReset,
  onFinalize,
  onSkip,
  onEndSession,
}: Props) {
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const voting = round?.status === "voting";
  const canReveal = voting && round.votedCount > 0;

  return (
    <section className={styles.controls} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{texts.facilitator.heading}</h2>
      {voting && <p className="hint">{texts.facilitator.votedCount(round.votedCount)}</p>}
      <div className={styles.actions}>
        {round !== null &&
          (voting ? (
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
          ))}
        {round !== null && (
          <>
            <button type="button" className="button" onClick={onReset}>
              {texts.facilitator.reset}
            </button>
            <button type="button" className="button" onClick={onSkip}>
              {texts.facilitator.skip}
            </button>
          </>
        )}
        <button
          type="button"
          className="button"
          aria-haspopup="dialog"
          onClick={() => {
            setConfirming(true);
          }}
        >
          {texts.facilitator.endSession}
        </button>
      </div>
      {voting && !canReveal && (
        <p id={`${id}-reason`} className="hint">
          {texts.facilitator.revealUnavailable}
        </p>
      )}
      {confirming && (
        <EndSessionDialog
          onConfirm={onEndSession}
          onClose={() => {
            setConfirming(false);
          }}
        />
      )}
    </section>
  );
}

/**
 * Native modal confirmation: ending is irreversible (FR-028a), so it needs an explicit second
 * step. "Cancelar" gets the focus first, and Escape closes it like "Cancelar".
 */
function EndSessionDialog({
  onConfirm,
  onClose,
}: {
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    const opener = document.activeElement;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={`${id}-heading`}
      aria-describedby={`${id}-warning`}
      onClose={onClose}
    >
      <h2 id={`${id}-heading`}>{texts.facilitator.endHeading}</h2>
      <p id={`${id}-warning`}>{texts.facilitator.endWarning}</p>
      <div className={styles.actions}>
        <button
          type="button"
          className="button button-primary"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {texts.facilitator.endConfirm}
        </button>
        <button ref={cancelRef} type="button" className="button" onClick={onClose}>
          {texts.facilitator.endCancel}
        </button>
      </div>
    </dialog>
  );
}
