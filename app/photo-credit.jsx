// The credits Google asks for. Each photo's author: a camera glyph and a small corner pill keep it from reading as a place name.
// And its name beside places it found, wherever they aren't on its own map (docs/architecture/google-cost.md).

import { HugeiconsIcon } from "@hugeicons/react";
import { Camera01Icon } from "@hugeicons/core-free-icons";

export function PhotoCredit({ author }) {
  if (!author?.name) return null;
  return <small className="photo-credit">
    <HugeiconsIcon icon={Camera01Icon} size={11} aria-hidden="true"/>
    <span className="sr-only">Photo by </span>
    {author.uri ? <a href={author.uri} target="_blank" rel="noreferrer">{author.name}</a> : author.name}
  </small>;
}

/** In the same box as the places: results is what the list shows; nothing of Google's in it, nothing said. row: it's a list's last row. */
export function GoogleCredit({ results, row = false }) {
  const theirs = results.filter(result => result.source === "google").length;
  if (!theirs) return null;
  const line = <p className="google-credit">{theirs === results.length ? "Results" : "Some results"} from <span translate="no">Google Maps</span></p>;
  return row ? <li>{line}</li> : line;
}
