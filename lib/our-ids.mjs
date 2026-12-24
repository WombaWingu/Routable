// The ids of our own places (docs/architecture/places.md, rule 1): "otw_" and a number the build gives once and never again.

/** Whether an id is one of ours. Everything else with an id is Google's. */
export const isOurs = id => typeof id === "string" && id.startsWith("otw_");
/** Our id for the nth place on the list. The build's ledger counts them (scripts/places/ledger.mjs): one is never given to another place. */
export const ourId = n => `otw_bos${String(n).padStart(17, "0")}`;
