import { useGSAP } from "@gsap/react";
import type { ParticipantView } from "@planning-poker/domain";
import { gsap } from "gsap";
import { useRef } from "react";
import { animateWithMotionPreference, fadeIn } from "../animation/motion.js";
import { texts } from "../i18n/pt-BR.js";
import { classNames } from "../styles/class-names.js";
import styles from "./ParticipantList.module.css";

gsap.registerPlugin(useGSAP);

interface Props {
  readonly participants: readonly ParticipantView[];
  readonly viewerId: string | null;
  /** While voting, "already voted" is shown; otherwise the vote status is hidden. */
  readonly showVotes: boolean;
}

/**
 * FR-005: who is in the room, who facilitates, who is disconnected and, in the current round,
 * who already voted. Every state is written as text, never conveyed by color alone.
 */
export function ParticipantList({ participants, viewerId, showVotes }: Props) {
  const listRef = useRef<HTMLUListElement>(null);
  const knownIds = useRef<ReadonlySet<string> | null>(null);

  // Feedback for people entering the room (Principle V): only new rows, after they render.
  useGSAP(
    () => {
      const ids = participants.map((p) => p.id);
      const previous = knownIds.current;
      knownIds.current = new Set(ids);
      const list = listRef.current;
      if (previous === null || list === null) return;

      const added = ids
        .filter((id) => !previous.has(id))
        .flatMap((id) => [...list.querySelectorAll(`[data-participant-id="${CSS.escape(id)}"]`)]);
      if (added.length === 0) return;
      animateWithMotionPreference({
        full: () => {
          gsap.from(added, { opacity: 0, y: 8, duration: 0.25, ease: "power2.out" });
        },
        reduced: () => {
          fadeIn(added);
        },
      });
    },
    { scope: listRef, dependencies: [participants], revertOnUpdate: true },
  );

  return (
    <section aria-labelledby="participants-heading">
      <h2 id="participants-heading">{texts.participants.heading(participants.length)}</h2>
      <ul ref={listRef} className={styles.list}>
        {participants.map((participant) => (
          <li
            key={participant.id}
            className={styles.item}
            data-participant-id={participant.id}
            data-connected={participant.connected}
            data-has-voted={showVotes && participant.hasVoted}
          >
            <span className={styles.name}>
              {participant.displayName}
              {participant.id === viewerId && (
                <span className={styles.you}> {texts.participants.you}</span>
              )}
            </span>
            <span className={styles.badges}>
              {participant.isFacilitator && (
                <span className={styles.badge}>{texts.participants.facilitator}</span>
              )}
              {!participant.connected && (
                <span className={classNames(styles.badge, styles.offline)}>
                  {texts.participants.disconnected}
                </span>
              )}
              {showVotes && (
                <span
                  className={classNames(styles.badge, participant.hasVoted && styles.voted)}
                  data-vote-status
                >
                  {participant.hasVoted ? texts.participants.voted : texts.participants.notVoted}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
