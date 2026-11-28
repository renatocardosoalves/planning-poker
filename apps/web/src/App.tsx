import { HomePage } from "./pages/HomePage.js";
import { RoomPage } from "./pages/RoomPage.js";
import { useRoute } from "./routing.js";

export function App() {
  const route = useRoute();
  return route.name === "room" ? (
    <RoomPage key={route.roomId} roomId={route.roomId} />
  ) : (
    <HomePage />
  );
}
