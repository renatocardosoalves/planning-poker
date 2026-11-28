import type { RoomView } from "@planning-poker/domain";
import { useSyncExternalStore } from "react";
import type { AppSocket } from "./socket.js";

export type ConnectionState = "connected" | "reconnecting" | "disconnected";

export interface Announcement {
  readonly id: number;
  readonly text: string;
}

export interface RoomStoreState {
  /** Last snapshot received from the server, the only source of truth (Principle III). */
  readonly view: RoomView | null;
  readonly connection: ConnectionState;
  /** Pending screen-reader announcements, oldest first. */
  readonly announcements: readonly Announcement[];
}

/** Members are plain functions (no `this`), so they can be passed around unbound. */
export interface RoomStore {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getSnapshot: () => RoomStoreState;
  /** Applies a snapshot unless its version is not newer than the last one (contract rule 4). */
  readonly applyView: (view: RoomView) => boolean;
  readonly setConnection: (connection: ConnectionState) => void;
  /** room:join was confirmed on the current socket: the indicator shows "connected" (R11). */
  readonly markJoined: () => void;
  /** "Tentar agora": asks the socket to connect right away. */
  readonly retryNow: () => void;
  readonly announce: (text: string) => void;
  /** Starts applying the socket's room:state; returns the cleanup (use it in an effect). */
  readonly listen: () => () => void;
  /** Starts deriving the connection state from the socket; returns the cleanup (R11). */
  readonly trackConnection: () => () => void;
}

/** R11: "reconnecting" for the first 30 s after the drop is detected, then "disconnected". */
export const RECONNECTING_WINDOW_MS = 30_000;

/** Older announcements are dropped so the queue cannot grow without bounds. */
const MAX_ANNOUNCEMENTS = 5;

export function createRoomStore(socket: AppSocket): RoomStore {
  let state: RoomStoreState = {
    view: null,
    // "connected" only once room:join is confirmed (markJoined), even if the socket is open.
    connection: "reconnecting",
    announcements: [],
  };
  let nextAnnouncementId = 1;
  const listeners = new Set<() => void>();

  function setState(next: RoomStoreState): void {
    state = next;
    for (const listener of listeners) listener();
  }

  function applyView(view: RoomView): boolean {
    if (state.view !== null && view.version <= state.view.version) return false;
    setState({ ...state, view });
    return true;
  }

  const onState = (view: RoomView): void => {
    applyView(view);
  };

  function setConnection(connection: ConnectionState): void {
    if (connection !== state.connection) setState({ ...state, connection });
  }

  // ── Connection state (R11): derived only from the socket, never from navigator.onLine. ──
  let giveUpTimer: ReturnType<typeof setTimeout> | null = null;

  function clearGiveUpTimer(): void {
    if (giveUpTimer !== null) clearTimeout(giveUpTimer);
    giveUpTimer = null;
  }

  /** The drop was detected, or an attempt failed: start the 30 s window once per outage. */
  function startOutage(): void {
    if (state.connection === "connected") setConnection("reconnecting");
    if (giveUpTimer !== null || state.connection === "disconnected") return;
    giveUpTimer = setTimeout(() => {
      giveUpTimer = null;
      // Attempts go on in the background; a successful room:join brings back "connected".
      if (state.connection !== "connected") setConnection("disconnected");
    }, RECONNECTING_WINDOW_MS);
  }

  const onDisconnect = (reason: string): void => {
    startOutage();
    // A server-side disconnect is not retried by Socket.IO: reconnect by hand (socket.active).
    if (!socket.active && reason === "io server disconnect") socket.connect();
  };
  const onAttempt = (): void => {
    if (state.connection !== "connected") startOutage();
  };
  /** Only anticipates the next attempt (SC-006); it never decides the state shown. */
  const onOnline = (): void => {
    socket.connect();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    applyView,
    setConnection,
    markJoined() {
      clearGiveUpTimer();
      setConnection("connected");
    },
    retryNow() {
      socket.connect();
    },
    announce(text) {
      const announcement = { id: nextAnnouncementId++, text };
      setState({
        ...state,
        announcements: [...state.announcements, announcement].slice(-MAX_ANNOUNCEMENTS),
      });
    },
    listen() {
      socket.on("room:state", onState);
      return () => {
        socket.off("room:state", onState);
      };
    },
    trackConnection() {
      if (!socket.connected) startOutage();
      socket.on("disconnect", onDisconnect);
      socket.io.on("reconnect_attempt", onAttempt);
      window.addEventListener("online", onOnline);
      return () => {
        clearGiveUpTimer();
        socket.off("disconnect", onDisconnect);
        socket.io.off("reconnect_attempt", onAttempt);
        window.removeEventListener("online", onOnline);
      };
    },
  };
}

export function useRoomStore(store: RoomStore): RoomStoreState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
