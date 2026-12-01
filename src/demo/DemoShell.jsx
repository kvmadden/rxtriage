import { useEffect, useState } from "react";
import TriageBoard from "../TriageBoard.jsx";
import { applyOutcome, buildSeed } from "./pool.js";
import { buildShowcase, isShowcaseUrl } from "./showcase.js";

export default function DemoShell() {
  const [showcase, setShowcase] = useState(() => isShowcaseUrl(window.location.search));
  const [state, setState] = useState(() => (showcase ? buildShowcase() : buildSeed()));
  const [lastMember, setLastMember] = useState(null);
  const [resetVersion, setResetVersion] = useState(0);
  const look = "ledger";

  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    document.title = "RxTriage demo · Madden Mart";
  }, []);

  // Capture scripts wait for this flag: fonts loaded and two frames painted.
  useEffect(() => {
    if (!showcase) return undefined;
    let live = true;
    const root = document.documentElement;
    const done = () => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (live) root.dataset.showcaseReady = "1";
    }));
    const fonts = document.fonts;
    if (!fonts) { done(); return undefined; }
    const faces = ["400 16px \"IBM Plex Sans\"", "600 16px \"IBM Plex Sans\"", "700 16px \"IBM Plex Sans\"", "500 16px \"IBM Plex Mono\""];
    Promise.all(faces.map((face) => fonts.load(face).catch(() => null))).then(() => fonts.ready).then(done, done);
    return () => { live = false; delete root.dataset.showcaseReady; };
  }, [showcase]);

  useEffect(() => {
    if (lastMember) document.getElementById(`log-${lastMember}`)?.focus();
  }, [lastMember, state.callLog.length]);

  useEffect(() => {
    if (resetVersion > 0) document.querySelector(".reset-button")?.focus();
  }, [resetVersion]);

  function logOutcome(memberId, outcome) {
    setState((current) => applyOutcome(current, memberId, outcome));
    setLastMember(memberId);
  }

  function resetDemo() {
    setState(buildSeed());
    if (showcase) {
      setShowcase(false);
      window.history.replaceState(null, "", window.location.pathname);
    }
    setLastMember(null);
    setResetVersion((version) => version + 1);
    document.documentElement.dataset.theme = "light";
  }

  return <TriageBoard key={resetVersion} mode="demo" state={state} onReset={resetDemo} onOutcome={logOutcome} look={look} label="Demo · Madden Mart · fictional data" showcase={showcase} />;
}
