// Which illustration (app/boston-art.jsx) stands for a neighborhood or a kind of place. Drawings of the area, never a
// picture of a visit: they show where something is, not what somebody did.
import { groupOf } from "./suggest.mjs";
import { nearestArea } from "./excursion-card-meta.mjs";

const AREA_SCENE = {
  "North End": "steeple", "West End": "zakim", "Beacon Hill": "dome", "Back Bay": "brownstones", "South End": "bowfronts",
  Downtown: "customhouse", Boston: "customhouse", Chinatown: "gate", "Bay Village": "bowfronts", Seaport: "seaport",
  "South Boston": "beach", Charlestown: "obelisk", "East Boston": "skyline", Fenway: "ballpark", Longwood: "palazzo",
  "Mission Hill": "spires", "Jamaica Plain": "pond", Roxbury: "standpipe", Dorchester: "triples", Allston: "trolley",
  Brighton: "reservoir", "Kendall Square": "greatdome", "Central Square": "storefronts", "Harvard Square": "cupola",
  Cambridge: "cupola", "Inman Square": "triples", "Davis Square": "storefronts", "Union Square": "castle", Somerville: "castle",
  "Assembly Row": "zakim", "Coolidge Corner": "tudor", Brookline: "tudor",
  Chelsea: "skyline", Everett: "skyline", Revere: "beach", Quincy: "beach", Medford: "reservoir", Malden: "reservoir",
  Watertown: "reservoir", Newton: "reservoir",
};
const GROUP_SCENE = { sweet: "cup", food: "table", drink: "glasses", shop: "storefronts", culture: "palazzo", activity: "ballpark", outdoors: "pond", other: "harbor" };

/** The scene for a named area; the harbor for a name it doesn't know. */
export const sceneForArea = name => AREA_SCENE[name] ?? "harbor";
/** The scene for a kind of place: a suggestion's `group`, or a Google type. */
export const sceneForPlace = ({ group, primaryType } = {}) => GROUP_SCENE[group ?? groupOf(primaryType)] ?? "harbor";
/** One place's scene: its kind, or its neighborhood when it's of no kind we know. */
export const sceneFor = ({ primaryType, point } = {}) => groupOf(primaryType) === "other" ? sceneForArea(point ? nearestArea(point) : "Boston") : sceneForPlace({ primaryType });
