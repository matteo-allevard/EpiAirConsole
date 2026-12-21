import { lazy, Suspense, useEffect, useState } from "react";
import { Home, type CrashNotice } from "./pages/Home";
import { GamesCatalog } from "./pages/GamesCatalog";
import { GameResults, type FinishedGame } from "./pages/GameResults";
import { GamePlay } from "./game-host/GamePlay";
import { startBlockedReason } from "./game-host/catalog";
import { useConsoleRoom } from "./api/useConsoleRoom";
import { endGame, startGame, stopGame } from "./api/socket";
import { games } from "virtual:byoc-games";

// Only in `npm run dev`: the production build drops this page entirely.
const GameHostPreview = import.meta.env.DEV ? lazy(() => import("./dev/GameHostPreview")) : null;

function useLocation() {
  const [loc, setLoc] = useState({
    pathname: window.location.pathname,
    search: window.location.search,
  });
  useEffect(() => {
    const onPop = () =>
      setLoc({ pathname: window.location.pathname, search: window.location.search });
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return loc;
}

function navigate(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function App() {
  const { pathname, search } = useLocation();
  const selectedGameId = new URLSearchParams(search).get("game");
  const session = useConsoleRoom();
  // What the last game left behind: its results (E4-04), or why the platform stopped it (E4-05).
  const [finished, setFinished] = useState<FinishedGame | null>(null);
  const [crash, setCrash] = useState<CrashNotice | null>(null);

  const code = session.created?.code ?? null;
  const players = session.room?.players ?? [];
  const runningId = session.room?.game?.name;
  const runningGame = runningId ? (games.find((game) => game.id === runningId) ?? null) : null;

  if (GameHostPreview && pathname === "/dev/game-host") {
    return (
      <Suspense fallback={null}>
        <GameHostPreview />
      </Suspense>
    );
  }

  /** Starts a game in the room: the players stay connected from one game to the next. */
  function play(gameId: string) {
    if (!code) return;
    setFinished(null);
    setCrash(null);
    startGame(code, gameId);
    navigate("/");
  }

  if (code && finished) {
    const game = games.find((candidate) => candidate.id === finished.gameId);
    return (
      <GameResults
        game={finished}
        replayBlockedReason={game ? startBlockedReason(game, players.length) : "Game not found."}
        onReplay={() => game && play(game.id)}
        onChangeGame={() => {
          setFinished(null);
          navigate("/games");
        }}
        onLobby={() => {
          setFinished(null);
          navigate("/");
        }}
      />
    );
  }

  // After a crash, the lobby shows at once, before the server confirms that the game stopped.
  if (code && runningGame && !crash) {
    return (
      <GamePlay
        game={runningGame}
        players={players}
        hostId={session.room?.hostId ?? null}
        onStop={() => stopGame(code)}
        onEnd={(outcome, achievements) => {
          endGame({ gameId: runningGame.id, ...outcome });
          setFinished({
            gameId: runningGame.id,
            gameName: runningGame.name,
            players: [...players],
            ranking: outcome.ranking,
            scores: outcome.scores,
            achievements,
          });
        }}
        onCrash={({ reason, message }) => {
          stopGame(code, "crashed");
          setCrash({ gameName: runningGame.name, reason, message });
        }}
      />
    );
  }

  if (pathname === "/games") {
    return (
      <GamesCatalog
        onBack={() => navigate("/")}
        onSelect={(id) => navigate(`/?game=${encodeURIComponent(id)}`)}
        onPlay={play}
        selectedId={selectedGameId}
        playerCount={session.room ? players.length : null}
      />
    );
  }

  return (
    <Home
      session={session}
      crash={crash}
      onBrowseGames={() => navigate("/games")}
      onSelectGame={(id) => {
        if (id === null) navigate("/");
        else navigate(`/?game=${encodeURIComponent(id)}`);
      }}
      onPlay={play}
    />
  );
}
