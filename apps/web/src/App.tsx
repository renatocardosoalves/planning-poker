import { useSyncExternalStore } from "react";
import { HomePage } from "./pages/HomePage.js";
import { RoomPage } from "./pages/RoomPage.js";

/** The app has two screens only, so routing is a tiny hook instead of a library (R13). */
export type Route = { readonly name: "home" } | { readonly name: "room"; readonly roomId: string };

const ROOM_PATH = /^\/r\/([^/]+)\/?$/;

export function parseRoute(pathname: string): Route {
  const match = ROOM_PATH.exec(pathname);
  const roomId = match?.[1];
  return roomId === undefined ? { name: "home" } : { name: "room", roomId };
}

const NAVIGATION_EVENT = "app:navigate";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(NAVIGATION_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(NAVIGATION_EVENT, onChange);
  };
}

/** Moves to another screen without reloading the page. */
export function navigate(path: string): void {
  window.history.pushState(null, "", path);
  window.dispatchEvent(new Event(NAVIGATION_EVENT));
}

export function useRoute(): Route {
  const pathname = useSyncExternalStore(subscribe, () => window.location.pathname);
  return parseRoute(pathname);
}

export function App() {
  const route = useRoute();
  return route.name === "room" ? <RoomPage key={route.roomId} /> : <HomePage />;
}
