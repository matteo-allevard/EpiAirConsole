import { useEffect, useState } from "react";
import { Home } from "./pages/Home";
import { GamesCatalog } from "./pages/GamesCatalog";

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

  if (pathname === "/games") {
    return (
      <GamesCatalog
        onBack={() => navigate("/")}
        onSelect={(id) => navigate(`/?game=${encodeURIComponent(id)}`)}
        selectedId={selectedGameId}
      />
    );
  }

  return (
    <Home
      onBrowseGames={() => navigate("/games")}
      onSelectGame={(id) => {
        if (id === null) navigate("/");
        else navigate(`/?game=${encodeURIComponent(id)}`);
      }}
    />
  );
}
