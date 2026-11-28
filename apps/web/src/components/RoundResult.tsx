import { useGSAP } from "@gsap/react";
import type { RoundResultView } from "@planning-poker/domain";
import { gsap } from "gsap";
import { useId, useRef } from "react";
import { animateWithMotionPreference } from "../animation/motion.js";
import { formatAverage, texts } from "../i18n/pt-BR.js";
import { classNames } from "../styles/class-names.js";
import styles from "./RoundResult.module.css";

gsap.registerPlugin(useGSAP);

interface Props {
  readonly roundNumber: number;
  readonly result: RoundResultView;
}

/**
 * Average, distribution and consensus, exactly as computed by the server (FR-018 to FR-021).
 */
export function RoundResult({ roundNumber, result }: Props) {
  const id = useId();
  const consensusRef = useRef<HTMLParagraphElement>(null);

  // A single highlight of the consensus (scale 1 → 1.05 → 1, 400 ms); no motion when reduced.
  useGSAP(
    () => {
      const target = consensusRef.current;
      if (target === null || result.consensus === null) return;
      animateWithMotionPreference({
        full: () => {
          gsap.fromTo(
            target,
            { scale: 1 },
            { scale: 1.05, duration: 0.2, ease: "power1.out", yoyo: true, repeat: 1 },
          );
        },
      });
    },
    { dependencies: [roundNumber, result.consensus], revertOnUpdate: true },
  );

  return (
    <section className={styles.result} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{texts.result.heading}</h2>
      <p
        ref={consensusRef}
        className={classNames(styles.consensus, result.consensus !== null && styles.agreed)}
      >
        {result.consensus === null
          ? texts.result.noConsensus
          : texts.result.consensus(result.consensus)}
      </p>
      <p className={styles.average}>
        <span>{texts.result.averageLabel}</span>
        <strong className={styles.averageValue}>{formatAverage(result.average)}</strong>
      </p>
      <p className="hint">{texts.result.averageHint}</p>
      <table className={styles.distribution}>
        <caption>{texts.result.distributionCaption}</caption>
        <thead>
          <tr>
            <th scope="col">{texts.result.cardColumn}</th>
            <th scope="col">{texts.result.votesColumn}</th>
          </tr>
        </thead>
        <tbody>
          {result.distribution.map((entry) => (
            <tr key={String(entry.card)}>
              <th scope="row">{String(entry.card)}</th>
              <td>{texts.result.voteCount(entry.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
