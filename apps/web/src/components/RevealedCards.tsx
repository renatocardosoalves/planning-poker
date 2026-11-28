import { useGSAP } from "@gsap/react";
import type { RevealedVoteView } from "@planning-poker/domain";
import { gsap } from "gsap";
import { useId, useRef } from "react";
import { animateWithMotionPreference, fadeIn } from "../animation/motion.js";
import { cardLabel, texts } from "../i18n/pt-BR.js";
import styles from "./RevealedCards.module.css";

gsap.registerPlugin(useGSAP);

/** The whole flip, stagger included, stays within 600 ms (R12). */
const FLIP_DURATION_S = 0.3;
const MAX_STAGGER_TOTAL_S = 0.3;

interface Props {
  readonly roundNumber: number;
  readonly votes: readonly RevealedVoteView[];
}

/**
 * Every vote of the revealed round (FR-017). The values are in the DOM before the animation
 * starts, so screen readers and tests never wait for it (Principle V).
 */
export function RevealedCards({ roundNumber, votes }: Props) {
  const id = useId();
  const listRef = useRef<HTMLUListElement>(null);

  useGSAP(
    () => {
      const cards = listRef.current?.querySelectorAll("[data-card-face]");
      if (cards === undefined || cards.length === 0) return;
      const stagger =
        cards.length > 1 ? Math.min(0.05, MAX_STAGGER_TOTAL_S / (cards.length - 1)) : 0;
      animateWithMotionPreference({
        full: () => {
          gsap.from(cards, {
            rotationY: 180,
            duration: FLIP_DURATION_S,
            ease: "power2.out",
            stagger,
          });
        },
        reduced: () => {
          fadeIn(cards);
        },
      });
    },
    { scope: listRef, dependencies: [roundNumber], revertOnUpdate: true },
  );

  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{texts.result.cardsHeading}</h2>
      <ul ref={listRef} className={styles.cards}>
        {votes.map((vote) => (
          <li key={vote.participantId} className={styles.item}>
            <span className={styles.face} data-card-face>
              <span className="visually-hidden">{cardLabel(vote.card)}</span>
              <span aria-hidden="true">{String(vote.card)}</span>
            </span>
            <span className={styles.name}>{vote.displayName}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
