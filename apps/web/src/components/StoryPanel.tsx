import type { CurrentStoryView } from "@planning-poker/domain";
import { texts } from "../i18n/pt-BR.js";
import styles from "./StoryPanel.module.css";

/**
 * The story being estimated (FR-010). Title and description are plain text, never HTML nor
 * auto-linked; the optional link is http(s) only and opens without revealing the room
 * (rel="noopener noreferrer" plus the server's Referrer-Policy).
 */
export function StoryPanel({ story }: { readonly story: CurrentStoryView }) {
  return (
    <section className={styles.panel} aria-labelledby="current-story-heading">
      <h2 id="current-story-heading" className={styles.kicker}>
        {texts.story.currentHeading}
      </h2>
      <p className={styles.title}>{story.title}</p>
      {story.description !== null && <p className={styles.description}>{story.description}</p>}
      {story.link !== null && (
        <p className={styles.link}>
          <span className="visually-hidden">{texts.story.linkLabel}</span>
          <a href={story.link} target="_blank" rel="noopener noreferrer">
            {story.link}
          </a>
        </p>
      )}
    </section>
  );
}
