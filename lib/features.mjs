// Switches set at build time in .env.local (or the host's env), so a risky part can be turned off with a redeploy.
// NEXT_PUBLIC_FEED=off hides the Feed tab, friends, sharing and the Friends map scope; walks work as before.
export const feedOn = process.env.NEXT_PUBLIC_FEED !== "off";
// NEXT_PUBLIC_SHARE_PHOTOS=on lets a share carry photos. Off until the role checks in
// supabase/verify-share-photos.sql pass against the live project.
export const sharePhotosOn = feedOn && process.env.NEXT_PUBLIC_SHARE_PHOTOS === "on";
// NEXT_PUBLIC_EVENTS=on shows "On this day": events on the day you pick, and walks that start where one ends.
export const eventsOn = process.env.NEXT_PUBLIC_EVENTS === "on";
