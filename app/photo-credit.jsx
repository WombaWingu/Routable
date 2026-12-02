// Google requires each photo's author credit. A camera glyph and a small corner pill keep it from reading as a place name.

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
