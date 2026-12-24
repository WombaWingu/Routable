// What signing out would take from this browser, in words, and the photos as files to keep (durability spec §9.2).

/** left: { walks: titles, others: how many other changes, photos: how many, offline }. */
export function signOutWords({ walks = [], others = 0, photos = 0, offline = false }) {
  const more = walks.length - 1;
  const what = walks.length ? `${walks[0]}${more ? `${others ? "," : " and"} ${more} other ${more === 1 ? "walk" : "walks"}` : ""}${others ? " and your latest changes" : ""}`
    : others ? "Your latest changes" : null;
  const many = walks.length !== 1 || others > 0, them = many ? "them" : "it";
  const saved = what && (offline ? `You’re offline, so ${walks.length ? what : "your latest changes"} ${many ? "haven’t" : "hasn’t"} reached your account yet. Signing out now would remove ${them} from this browser.`
    : `${what} ${many ? "haven’t" : "hasn’t"} reached your account yet, so signing out now would remove ${them} from this browser.`);
  const pictures = photos > 0 && `${photos === 1 ? "A photo from your walks is" : `${photos} photos from your walks are`} kept only in this browser. Save ${photos === 1 ? "it" : "them"} before you sign out.`;
  return {
    text: [saved, pictures].filter(Boolean).join(" "),
    action: what ? `Sign out and remove ${photos ? "them" : them}` : `Sign out without ${photos === 1 ? "it" : "them"}`,
    stay: what ? "Stay signed in" : "Cancel",
    again: what ? `Try saving ${them} again` : null,
    save: photos > 0 ? `Save ${photos === 1 ? "the photo" : `${photos} photos`}` : null,
  };
}

/** Whether signing out would take more than asked named, which you've said may go. The same words again would look like nothing happened. */
export const takesMore = (left, asked) => (left.walks.length > asked.walks.length || left.walks.some(title => !asked.walks.includes(title))
  || left.others > asked.others || left.photos > asked.photos) && signOutWords(left).text !== signOutWords(asked).text;

/** The photos kept here, as files: data URLs decoded by hand, so no request is made for them. One that's a file already stays. */
export const photoFiles = photos => photos.map((src, index) => {
  if (src instanceof Blob) return src;
  const [head, body] = src.split(","), type = head.match(/^data:([^;]+)/)?.[1] ?? "image/jpeg";
  return new File([Uint8Array.from(atob(body), char => char.charCodeAt(0))], `ontheway-${index + 1}.${type.split("/")[1].replace("jpeg", "jpg")}`, { type });
});

/** To the phone's share sheet (which can save them all at once), or as downloads where there is none. */
export async function savePhotos(photos) {
  const files = photoFiles(photos);
  if (navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); } catch (error) { if (error?.name !== "AbortError") throw error; }
    return;
  }
  for (const file of files) { // shortcut: one download each, which a browser may ask about once; zip them if people keep many
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  }
}
