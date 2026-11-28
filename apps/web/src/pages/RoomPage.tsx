import {
  validateDisplayName,
  type Card,
  type ErrorCode,
  type NumericCard,
  type RoomEvent,
  type StoryDetailsView,
  type StoryId,
  type StoryInput,
  type StoryView,
} from "@planning-poker/domain";
import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { ConnectionIndicator } from "../components/ConnectionIndicator.js";
import { Deck } from "../components/Deck.js";
import { FacilitatorControls } from "../components/FacilitatorControls.js";
import { FinalizeDialog } from "../components/FinalizeDialog.js";
import { LiveAnnouncer } from "../components/LiveAnnouncer.js";
import { ParticipantList } from "../components/ParticipantList.js";
import { RevealedCards } from "../components/RevealedCards.js";
import { RoundResult } from "../components/RoundResult.js";
import { StoryForm } from "../components/StoryForm.js";
import { StoryPanel } from "../components/StoryPanel.js";
import { StoryQueue } from "../components/StoryQueue.js";
import { Summary } from "../components/Summary.js";
import { announcements, errorMessages, texts } from "../i18n/pt-BR.js";
import { clearToken, getToken, saveToken } from "../realtime/identity.js";
import { createRoomStore, useRoomStore, type RoomStore } from "../realtime/room-store.js";
import { request, socket } from "../realtime/socket.js";
import { navigate } from "../routing.js";
import styles from "./RoomPage.module.css";

type Phase =
  | { readonly name: "loading" }
  | { readonly name: "askName"; readonly error: string | null }
  | { readonly name: "notFound" }
  | { readonly name: "expired" }
  | { readonly name: "full" }
  | { readonly name: "ended" }
  | { readonly name: "joined" };

interface JoinAttempt {
  readonly token?: string;
  readonly displayName?: string;
}

/** Sends room:join and maps the answer to the next screen (contract, "Detalhes do room:join"). */
async function joinRoom(roomId: string, store: RoomStore, attempt: JoinAttempt): Promise<Phase> {
  const ack = await request("room:join", { roomId, ...attempt });
  if (ack.ok) {
    if (ack.token !== undefined) saveToken(roomId, ack.token);
    store.applyView(ack.view);
    store.markJoined();
    return { name: "joined" };
  }
  switch (ack.error) {
    case "ROOM_NOT_FOUND":
      clearToken(roomId);
      return { name: "notFound" };
    case "ROOM_FULL":
      return { name: "full" };
    case "SESSION_ENDED":
      return { name: "ended" };
    case "NAME_TAKEN":
      // FR-031: back after leaving the list, but the last name is taken. The form retries
      // with the same token and a new name.
      return { name: "askName", error: errorMessages.NAME_TAKEN };
    case "NAME_REQUIRED":
      // The saved token is unknown to this room: ask for a name as a new person.
      clearToken(roomId);
      return { name: "askName", error: null };
    default:
      return { name: "askName", error: errorMessages[ack.error] };
  }
}

/** A participant rejoins with the token; a read-only visitor of an ended session, with nothing. */
function rejoinAttempt(roomId: string): JoinAttempt {
  const token = getToken(roomId);
  return token === undefined ? {} : { token };
}

/** Decides the first screen: rejoin with the saved token, or check the room before asking a name. */
async function enterRoom(roomId: string, store: RoomStore): Promise<Phase> {
  const token = getToken(roomId);
  // With a token, join directly: someone already in a full room must still get back in.
  if (token !== undefined) return joinRoom(roomId, store, { token });

  const peek = await request("room:peek", { roomId });
  if (!peek.ok) return { name: "askName", error: errorMessages[peek.error] };
  switch (peek.status) {
    case "not_found":
      return { name: "notFound" };
    case "full":
      return { name: "full" };
    case "ended":
      // FR-028a: anyone with the link reads the summary, without giving a name.
      return joinRoom(roomId, store, {});
    case "open":
      return { name: "askName", error: null };
  }
}

/**
 * Screen-reader announcements; data comes from the room:state already applied (contract).
 * Only the latest announcement is read, so finishing a story and starting the next one are
 * said together, and the storyStarted that follows is not repeated (`started` remembers it).
 */
function announce(store: RoomStore, event: RoomEvent, started: { id: StoryId | null }): void {
  const { view } = store.getSnapshot();
  const next = view?.currentStory ?? null;
  const withNext = (text: string) =>
    next === null ? text : `${text} ${announcements.storyStarted(next.title)}`;
  switch (event.type) {
    case "participantJoined":
      if (event.participantId !== view?.me?.participantId) {
        store.announce(announcements.participantJoined(event.displayName));
      }
      return;
    case "participantLeft":
      store.announce(announcements.participantLeft(event.displayName));
      return;
    case "facilitatorChanged":
      store.announce(announcements.facilitatorChanged(event.displayName));
      return;
    case "votesRevealed":
      // Average and consensus are read from the state already applied, never from the event.
      if (view?.round?.status === "revealed") {
        const { average, consensus } = view.round.result;
        store.announce(announcements.votesRevealed(average, consensus));
      }
      return;
    case "roundReset":
      store.announce(announcements.roundReset());
      return;
    case "storyFinalized":
      started.id = next?.id ?? null;
      store.announce(withNext(announcements.storyFinalized(event.estimate)));
      return;
    case "storySkipped":
      started.id = next?.id ?? null;
      store.announce(withNext(announcements.storySkipped()));
      return;
    case "sessionEnded":
      store.announce(announcements.sessionEnded());
      return;
    case "storyStarted":
      if (started.id === event.storyId) {
        started.id = null;
        return;
      }
      if (view?.currentStory?.id === event.storyId) {
        store.announce(announcements.storyStarted(view.currentStory.title));
      }
      return;
    default:
      // The other events get their announcements with their user stories.
      return;
  }
}

export function RoomPage({ roomId }: { readonly roomId: string }) {
  const [store] = useState(() => createRoomStore(socket));
  const [phase, setPhase] = useState<Phase>({ name: "loading" });

  /** What to send again on every reconnection; null until the first join succeeds (R5). */
  const rejoin = useRef<JoinAttempt | null>(null);

  useEffect(() => store.listen(), [store]);
  useEffect(() => store.trackConnection(), [store]);

  useEffect(() => {
    rejoin.current = phase.name === "joined" ? rejoinAttempt(roomId) : null;
  }, [phase, roomId]);

  // R5, FR-030: on every (re)connection, join again with the saved token. The server restores
  // name, role and vote, or answers NAME_TAKEN when the person left the list meanwhile.
  useEffect(() => {
    let active = true;
    const onConnect = (): void => {
      const attempt = rejoin.current;
      if (attempt === null) return;
      void joinRoom(roomId, store, attempt)
        .then((next) => {
          if (active) setPhase(next);
        })
        .catch(() => undefined);
    };
    // FR-040: the room was discarded for inactivity while this page was in it.
    const onExpired = (): void => {
      rejoin.current = null;
      clearToken(roomId);
      setPhase({ name: "expired" });
    };
    socket.on("connect", onConnect);
    socket.on("room:expired", onExpired);
    return () => {
      active = false;
      socket.off("connect", onConnect);
      socket.off("room:expired", onExpired);
    };
  }, [roomId, store]);

  useEffect(() => {
    const started: { id: StoryId | null } = { id: null };
    const onEvent = (event: RoomEvent): void => {
      announce(store, event, started);
    };
    socket.on("room:event", onEvent);
    return () => {
      socket.off("room:event", onEvent);
    };
  }, [store]);

  useEffect(() => {
    let active = true;
    void enterRoom(roomId, store)
      .catch(() => ({ name: "askName", error: texts.genericError }) as const)
      .then((next) => {
        if (active) setPhase(next);
      });
    return () => {
      active = false;
    };
  }, [roomId, store]);

  async function joinWithName(displayName: string): Promise<void> {
    const token = getToken(roomId);
    try {
      setPhase(
        await joinRoom(
          roomId,
          store,
          token === undefined ? { displayName } : { token, displayName },
        ),
      );
    } catch {
      setPhase({ name: "askName", error: texts.genericError });
    }
  }

  return (
    <main className="page">
      <RoomContent phase={phase} store={store} onJoin={joinWithName} />
      <LiveAnnouncer store={store} />
    </main>
  );
}

function RoomContent({
  phase,
  store,
  onJoin,
}: {
  readonly phase: Phase;
  readonly store: RoomStore;
  readonly onJoin: (name: string) => Promise<void>;
}) {
  switch (phase.name) {
    case "loading":
      return (
        <>
          <h1>{texts.room.title}</h1>
          <p>{texts.room.loading}</p>
        </>
      );
    case "notFound":
      return <Unavailable message={texts.room.notFound} />;
    case "expired":
      return <Unavailable message={texts.room.expired} />;
    case "full":
      return <Unavailable message={texts.room.full} />;
    case "ended":
      return <Unavailable message={errorMessages.SESSION_ENDED} />;
    case "askName":
      return <JoinForm error={phase.error} onJoin={onJoin} />;
    case "joined":
      return <Room store={store} />;
  }
}

function Unavailable({ message }: { readonly message: string }) {
  return (
    <>
      <h1>{texts.room.title}</h1>
      <p>{message}</p>
      <a
        className="button button-primary"
        href="/"
        onClick={(event) => {
          event.preventDefault();
          navigate("/");
        }}
      >
        {texts.room.createNewRoom}
      </a>
    </>
  );
}

function JoinForm({
  error,
  onJoin,
}: {
  readonly error: string | null;
  readonly onJoin: (name: string) => Promise<void>;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const shownError = localError ?? error;

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const valid = validateDisplayName(name);
    if (!valid.ok) {
      setLocalError(errorMessages[valid.error]);
      return;
    }
    setLocalError(null);
    setSending(true);
    void onJoin(valid.value).finally(() => {
      setSending(false);
    });
  }

  return (
    <>
      <h1>{texts.room.joinTitle}</h1>
      <p>{texts.room.joinIntro}</p>
      <form className={styles.joinForm} onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor={`${id}-name`}>{texts.room.nameLabel}</label>
          <input
            id={`${id}-name`}
            autoComplete="nickname"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
            aria-invalid={shownError !== null}
            aria-describedby={shownError === null ? undefined : `${id}-error`}
          />
          {shownError !== null && (
            <p id={`${id}-error`} className="error-text" role="alert">
              {shownError}
            </p>
          )}
        </div>
        <button type="submit" className="button button-primary" disabled={sending}>
          {sending ? texts.room.joining : texts.room.join}
        </button>
      </form>
    </>
  );
}

async function send<T extends { ok: boolean; error?: ErrorCode }>(
  store: RoomStore,
  pending: Promise<T>,
): Promise<ErrorCode | null> {
  try {
    const ack = await pending;
    if (ack.ok) return null;
    const error = ack.error ?? "INVALID_PAYLOAD";
    store.announce(errorMessages[error]);
    return error;
  } catch {
    store.announce(texts.genericError);
    return "INVALID_PAYLOAD";
  }
}

function Room({ store }: { readonly store: RoomStore }) {
  const { view } = useRoomStore(store);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  /** The round whose final-estimate dialog is open, so a new round never reopens it. */
  const [finalizing, setFinalizing] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const summaryId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const endedRef = useRef<HTMLHeadingElement>(null);
  const session = view?.session ?? null;
  const sessionOnEntry = useRef(session);

  // FR-035: entering the room moves the focus to its title, so keyboard and screen-reader
  // users start from the top of the new screen instead of a button that no longer exists.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  // Ending the session replaces the whole room with the summary; the focus follows it.
  useEffect(() => {
    if (session === "ended" && sessionOnEntry.current !== "ended") endedRef.current?.focus();
  }, [session]);

  if (view === null) return null;

  const me = view.me;
  const isFacilitator = me?.isFacilitator ?? false;
  const { round } = view;
  const voting = round?.status === "voting";
  const roundKey =
    view.currentStory === null || round === null
      ? null
      : `${view.currentStory.id}:${String(round.number)}`;

  async function copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopy("copied");
      store.announce(texts.room.linkCopied);
    } catch {
      setCopy("failed");
    }
  }

  function vote(card: Card): void {
    void send(store, request("vote:cast", { card }));
  }

  function retract(): void {
    void send(store, request("vote:retract", {}));
  }

  function reveal(): void {
    void send(store, request("round:reveal", {}));
  }

  function reset(): void {
    void send(store, request("round:reset", {}));
  }

  function finalize(estimate: NumericCard): void {
    void send(store, request("story:finalize", { estimate }));
  }

  function skip(): void {
    void send(store, request("story:skip", {}));
  }

  async function loadDetails(storyId: StoryId): Promise<StoryDetailsView | null> {
    try {
      const ack = await request("story:get", { storyId });
      if (ack.ok) return ack.story;
      store.announce(errorMessages[ack.error]);
    } catch {
      store.announce(texts.genericError);
    }
    return null;
  }

  async function updateStory(storyId: StoryId, input: StoryInput): Promise<ErrorCode | null> {
    const error = await send(store, request("story:update", { storyId, ...input }));
    if (error === null) store.announce(texts.story.updated(input.title));
    return error;
  }

  function removeStory(story: StoryView): void {
    void send(store, request("story:remove", { storyId: story.id })).then((error) => {
      if (error === null) store.announce(texts.story.removed(story.title));
    });
  }

  async function addStory(input: StoryInput): Promise<ErrorCode | null> {
    const error = await send(store, request("story:add", input));
    if (error === null) store.announce(texts.story.added(input.title));
    return error;
  }

  function endSession(): void {
    void send(store, request("session:end", {}));
  }

  const header = (
    <header className={styles.header}>
      <h1 ref={titleRef} tabIndex={-1}>
        {texts.room.title}
      </h1>
      <ConnectionIndicator store={store} />
      <div className={styles.share}>
        <button type="button" className="button" onClick={() => void copyLink()}>
          {texts.room.copyLink}
        </button>
        {copy === "copied" && <span className="hint">{texts.room.linkCopied}</span>}
        {copy === "failed" && <span className="error-text">{texts.room.copyFailed}</span>}
      </div>
    </header>
  );

  // FR-028a: an ended session is read-only; only the summary is left to see.
  if (view.session === "ended") {
    return (
      <>
        {header}
        <div className={styles.ended}>
          <h2 ref={endedRef} tabIndex={-1}>
            {texts.room.endedHeading}
          </h2>
          <p>{texts.room.endedIntro}</p>
          <Summary summary={view.summary} onCopied={store.announce} />
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <div className={styles.layout}>
        <div className={styles.main}>
          {view.currentStory === null ? (
            <p>{noCurrentStoryText(isFacilitator, view.stories.length > 0)}</p>
          ) : (
            <StoryPanel story={view.currentStory} />
          )}
          {round?.status === "revealed" && (
            <>
              <RevealedCards roundNumber={round.number} votes={round.votes} />
              <RoundResult roundNumber={round.number} result={round.result} />
            </>
          )}
          {round !== null && (
            <Deck
              selected={me?.vote ?? null}
              disabled={me === null || !voting}
              revealed={round.status === "revealed"}
              onVote={vote}
              onRetract={retract}
            />
          )}
          {isFacilitator && (
            <FacilitatorControls
              round={round}
              onReveal={reveal}
              onReset={reset}
              onFinalize={() => {
                setFinalizing(roundKey);
              }}
              onSkip={skip}
              onEndSession={endSession}
            />
          )}
          {isFacilitator &&
            round?.status === "revealed" &&
            finalizing !== null &&
            finalizing === roundKey && (
              <FinalizeDialog
                suggestedEstimate={round.result.suggestedEstimate}
                onFinalize={finalize}
                onReset={reset}
                onSkip={skip}
                onClose={() => {
                  setFinalizing(null);
                }}
              />
            )}
          {isFacilitator && <StoryForm onSubmit={addStory} />}
          <div className={styles.summaryToggle}>
            <button
              type="button"
              className="button"
              aria-expanded={showSummary}
              aria-controls={summaryId}
              onClick={() => {
                setShowSummary((shown) => !shown);
              }}
            >
              {showSummary ? texts.room.hideSummary : texts.room.showSummary}
            </button>
            <div id={summaryId}>
              {showSummary && <Summary summary={view.summary} onCopied={store.announce} />}
            </div>
          </div>
          <StoryQueue
            stories={view.stories}
            isFacilitator={isFacilitator}
            onLoadDetails={loadDetails}
            onUpdate={updateStory}
            onRemove={removeStory}
          />
        </div>
        <aside className={styles.side}>
          <ParticipantList
            participants={view.participants}
            viewerId={me?.participantId ?? null}
            showVotes={voting}
          />
        </aside>
      </div>
    </>
  );
}

/** What the room shows with no current story: before the first one, or after the last one. */
function noCurrentStoryText(isFacilitator: boolean, hasStories: boolean): string {
  if (hasStories) return isFacilitator ? texts.room.newStoryHint : texts.room.waitingForNewStory;
  return isFacilitator ? texts.room.firstStoryHint : texts.room.waitingForStory;
}
