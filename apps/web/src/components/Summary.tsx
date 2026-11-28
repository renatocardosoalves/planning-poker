import { formatSummaryText, type SummaryView } from "@planning-poker/domain";
import { useId, useState } from "react";
import { texts } from "../i18n/pt-BR.js";
import styles from "./Summary.module.css";

interface Props {
  /** Built by the server (FR-027); the client never adds estimates up itself. */
  readonly summary: SummaryView;
  /** Screen-reader announcement once the text is in the clipboard. */
  readonly onCopied: (message: string) => void;
}

/**
 * FR-026 to FR-029: every settled story with its final estimate (or "sem estimativa"), the
 * total of the numeric estimates and a copy as plain text, one line per story.
 */
export function Summary({ summary, onCopied }: Props) {
  const id = useId();
  const [copyFailed, setCopyFailed] = useState(false);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(formatSummaryText(summary));
      setCopyFailed(false);
      onCopied(texts.summary.copied);
    } catch {
      setCopyFailed(true);
    }
  }

  return (
    <section className={styles.summary} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{texts.summary.heading}</h2>
      {summary.items.length === 0 ? (
        <p className="hint">{texts.summary.empty}</p>
      ) : (
        <table className={styles.table}>
          <caption className="visually-hidden">{texts.summary.heading}</caption>
          <thead>
            <tr>
              <th scope="col">{texts.summary.storyColumn}</th>
              <th scope="col">{texts.summary.estimateColumn}</th>
            </tr>
          </thead>
          <tbody>
            {summary.items.map((item) => (
              <tr key={item.storyId}>
                <td>{item.title}</td>
                <td className={styles.estimate}>
                  {item.finalEstimate === null
                    ? texts.summary.noEstimate
                    : String(item.finalEstimate)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{texts.summary.total}</th>
              <td className={styles.estimate} data-summary-total>
                {String(summary.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      )}
      <button type="button" className="button" onClick={() => void copy()}>
        {texts.summary.copy}
      </button>
      {copyFailed && <p className="error-text">{texts.summary.copyFailed}</p>}
    </section>
  );
}
