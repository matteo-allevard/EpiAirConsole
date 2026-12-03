import { lazy, Suspense } from "react";
import { Home } from "./pages/Home";

// Only in `npm run dev`: the production build drops this page entirely.
const GameHostPreview = import.meta.env.DEV ? lazy(() => import("./dev/GameHostPreview")) : null;

export function App() {
  if (GameHostPreview && window.location.pathname === "/dev/game-host") {
    return (
      <Suspense fallback={null}>
        <GameHostPreview />
      </Suspense>
    );
  }
  return <Home />;
}
