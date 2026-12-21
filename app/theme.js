"use client";

import { useCallback, useEffect, useState } from "react";
import { MOTION_KEY, applyMotion, readMotion } from "../lib/motion-choice.mjs";
import { THEME_KEY, applyTheme, readChoice, resolveTheme } from "../lib/theme.mjs";

const DARK_QUERY = "(prefers-color-scheme: dark)";
const systemDark = () => Boolean(globalThis.matchMedia?.(DARK_QUERY).matches);

/** The theme on the page right now ("light" or "dark"), following every change, whoever makes it. */
export function useResolvedTheme() {
  const [theme, setTheme] = useState("light");
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setTheme(root.dataset.theme === "dark" ? "dark" : "light");
    read();
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

/**
 * The person's choice ("system" | "light" | "dark") and a setter. Mount once (Planner): in System mode it follows
 * the phone switching between light and dark; an explicit choice ignores the system.
 */
export function useThemeChoice() {
  // null until the saved choice is read: applying "system" first flashed the other theme on start, and the phone
  // took its status bar colour from that flash (the first-paint script has already put the right one on the page)
  const [choice, setChoiceState] = useState(null);
  useEffect(() => { setChoiceState(readChoice()); }, []);
  useEffect(() => {
    if (!choice) return;
    applyTheme(resolveTheme(choice, systemDark()));
    if (choice !== "system") return;
    const query = globalThis.matchMedia?.(DARK_QUERY);
    const follow = () => applyTheme(resolveTheme("system", query.matches));
    query?.addEventListener("change", follow);
    return () => query?.removeEventListener("change", follow);
  }, [choice]);
  const setChoice = useCallback(next => {
    setChoiceState(next);
    try { localStorage.setItem(THEME_KEY, next); } catch {} // unsaved, it still applies for this visit
  }, []);
  return [choice ?? "system", setChoice];
}

/** "System" or "Less" from Settings, and a setter. Mount once (Planner). */
export function useMotionChoice() {
  const [choice, setChoice] = useState("system");
  useEffect(() => { const saved = readMotion(); setChoice(saved); applyMotion(saved); }, []);
  return [choice, useCallback(next => {
    setChoice(next);
    applyMotion(next);
    try { localStorage.setItem(MOTION_KEY, next); } catch {} // unsaved, it still applies for this visit
  }, [])];
}
