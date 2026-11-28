import { useRoomStore, type RoomStore } from "../realtime/room-store.js";

/**
 * Polite live region for screen readers (FR-036, R19). It is always rendered, so assistive
 * technology picks up changes; only the latest announcement is shown.
 */
export function LiveAnnouncer({ store }: { readonly store: RoomStore }) {
  const { announcements } = useRoomStore(store);
  const latest = announcements.at(-1);

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className="visually-hidden">
      {latest && <span key={latest.id}>{latest.text}</span>}
    </div>
  );
}
