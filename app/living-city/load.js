"use client";

// The one door to your map of Boston (app/living-city/kit.js): its code, and with it the drawing. Me and the replay ask here as they open, only
// with NEXT_PUBLIC_LIVING_CITY on; nobody else carries any of it. A failed try is forgotten, so the next time asks again.

let kit = null, asked = null;
/** Resolves to the kit once the city can be drawn; rejects where it can't be. */
export const loadCity = () => asked ??= import("./kit").then(async found => { await found.ready(); return kit = found; }).catch(error => { asked = null; throw error; });
/** The kit, if it's here already. */
export const cityKit = () => kit;
