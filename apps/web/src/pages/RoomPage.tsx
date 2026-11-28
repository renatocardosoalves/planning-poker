import { texts } from "../i18n/pt-BR.js";

/** Room screen; peek, join and the room itself arrive with User Story 1 (T057, T062). */
export function RoomPage() {
  return (
    <main>
      <h1>{texts.room.title}</h1>
      <p>{texts.room.loading}</p>
    </main>
  );
}
