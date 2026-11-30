"use client";

// Prototype harness (round 3, Phase 0): three arrival cards behind the picker. Nothing in the app imports this.
// Delete app/prototypes/ once a variant is picked.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RouteThumb } from "../../profile";
import { UndoToast, WalkingStrip } from "./shared";
import { Postcard } from "./postcard";
import { Ticket } from "./ticket";
import { Verdict } from "./verdict";
import { here, next, path } from "./data";
import "./proto.css";

const variants = [["Postcard", Postcard], ["Ticket", Ticket], ["Verdict", Verdict]];
const EXIT_MS = 200;

export default function ArrivalPrototype() {
  const [current, setCurrent] = useState(0);
  const [mountKey, setMountKey] = useState(0);
  const [phase, setPhase] = useState("arrived"); // arrived | leaving | walking-here | walking-next
  const leaveTo = useRef(null);
  const picker = useRef(null);
  const highlight = useRef(null);
  const items = useRef([]);

  useEffect(() => {
    const requested = parseInt(new URLSearchParams(location.search).get("v"), 10);
    if (requested >= 1 && requested <= variants.length) setCurrent(requested - 1);
    requestAnimationFrame(() => requestAnimationFrame(() => picker.current?.setAttribute("data-ready", "")));
  }, []);

  function moveHighlight() {
    const el = items.current[current];
    if (!el || !highlight.current) return;
    highlight.current.style.width = `${el.offsetWidth}px`;
    highlight.current.style.transform = `translateX(${el.offsetLeft}px)`;
  }
  useLayoutEffect(moveHighlight);
  useEffect(() => { window.addEventListener("resize", moveHighlight); return () => window.removeEventListener("resize", moveHighlight); });

  function replay() { setPhase("arrived"); setMountKey(key => key + 1); }
  function select(i) {
    if (i < 0 || i >= variants.length) return;
    setCurrent(i);
    const url = new URL(location);
    url.searchParams.set("v", i + 1);
    history.replaceState(null, "", url);
    replay();
  }
  function leave(to) {
    leaveTo.current = to;
    setPhase("leaving");
    setTimeout(() => setPhase(leaveTo.current), EXIT_MS);
  }

  useEffect(() => {
    function onKey(e) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= variants.length) select(num - 1);
      else if (e.key === "ArrowRight") select((current + 1) % variants.length);
      else if (e.key === "ArrowLeft") select((current - 1 + variants.length) % variants.length);
      else if (e.key === "r" || e.key === "R") replay();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const Variant = variants[current][1];
  const showCard = phase === "arrived" || phase === "leaving";
  return <main className="proto-screen">
    <div className="proto-map"><RouteThumb path={path}/></div>

    {showCard && <section key={`${current}-${mountKey}`} className={`proto-sheet ${phase === "leaving" ? "is-leaving" : ""}`}
      aria-label={`Arrived at ${here.name}`}>
      <Variant onContinue={() => leave("walking-next")}/>
    </section>}
    {phase === "arrived" && <UndoToast key={mountKey} onUndo={() => leave("walking-here")}/>}
    {phase === "walking-here" && <WalkingStrip to={here} onArrive={replay}/>}
    {phase === "walking-next" && <WalkingStrip to={next} onArrive={replay}/>}

    <nav ref={picker} className="proto-picker" data-position="top" aria-label="Prototype variants">
      <span ref={highlight} className="proto-picker-highlight" aria-hidden="true"></span>
      {variants.map(([name], i) => <button key={name} ref={el => { items.current[i] = el; }} className="proto-picker-item"
        data-active={i === current ? "" : undefined} aria-current={i === current ? "true" : undefined} onClick={() => select(i)}>{name}</button>)}
      <span className="proto-picker-divider" aria-hidden="true"></span>
      <button className="proto-picker-item proto-picker-replay" aria-label="Replay animation (R)" onClick={replay}>↻</button>
    </nav>
  </main>;
}
