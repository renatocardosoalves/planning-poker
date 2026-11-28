import { useEffect, useRef } from "react";
import { announcements, texts } from "../i18n/pt-BR.js";
import { useRoomStore, type ConnectionState, type RoomStore } from "../realtime/room-store.js";
import { classNames } from "../styles/class-names.js";
import styles from "./ConnectionIndicator.module.css";

/** Decorative icon of each state; the text next to it carries the meaning (never color alone). */
function StateIcon({ connection }: { readonly connection: ConnectionState }) {
  switch (connection) {
    case "connected":
      return (
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={styles.icon}>
          <circle cx="8" cy="8" r="6" fill="currentColor" />
        </svg>
      );
    case "reconnecting":
      return (
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={styles.icon}>
          <path
            d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "disconnected":
      return (
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" className={styles.icon}>
          <path
            d="M3 3l10 10M13 3L3 13"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

/**
 * FR-033, R11: the connection state, always visible in the header, with an icon and a text.
 * Each change is announced in the page's role="status" region; "Tentar agora" appears when the
 * automatic attempts have gone on for 30 s without success.
 */
export function ConnectionIndicator({ store }: { readonly store: RoomStore }) {
  const { connection } = useRoomStore(store);
  const previous = useRef(connection);

  useEffect(() => {
    if (previous.current === connection) return;
    previous.current = connection;
    store.announce(announcements.connection(connection));
  }, [connection, store]);

  return (
    <div className={styles.indicator} data-connection={connection}>
      <span className={classNames(styles.state, styles[connection])}>
        <StateIcon connection={connection} />
        {texts.connection[connection]}
      </span>
      {connection === "disconnected" && (
        <button type="button" className="button" onClick={store.retryNow}>
          {texts.connection.retryNow}
        </button>
      )}
    </div>
  );
}
