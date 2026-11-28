import { texts } from "../i18n/pt-BR.js";

/** Home screen; the create-room form arrives with User Story 1 (T056). */
export function HomePage() {
  return (
    <main>
      <h1>{texts.home.title}</h1>
      <p>{texts.home.intro}</p>
    </main>
  );
}
