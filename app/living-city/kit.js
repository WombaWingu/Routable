"use client";

// Everything only your map of Boston needs, in one piece of code: the picture and the map in Me, the end of a replay, the drawing, and what
// counts as a light. Fetched through load.js, never from the first screen.

export { default as YourCity } from "./your-city";
export { arriving, paintEnding } from "./ending";
export { loadTown as ready } from "./town";
