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
  readonly announce: (text: string) => void;
  /** Starts applying the socket's room:state; returns the cleanup (use it in an effect). */
  readonly listen: () => () => void;
}

/** Older announcements are dropped so the queue cannot grow without bounds. */
const MAX_ANNOUNCEMENTS = 5;

export function createRoomStore(socket: AppSocket): RoomStore {
  let state: RoomStoreState = {
    view: null,
    connection: socket.connected ? "connected" : "reconnecting",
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

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    applyView,
    setConnection(connection) {
      if (connection !== state.connection) setState({ ...state, connection });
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
  };
}

export function useRoomStore(store: RoomStore): RoomStoreState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
