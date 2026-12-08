// Emergency switches for Google spend, set at build time (.env.local or the host's env), optional features first
// (a walk in progress keeps working):
// NEXT_PUBLIC_GOOGLE_DISCOVERY=off stops Nearby Search (the map shows Google's own place icons instead).
export const googleDiscoveryOn = process.env.NEXT_PUBLIC_GOOGLE_DISCOVERY !== "off";
// NEXT_PUBLIC_GOOGLE_PHOTOS=off stops Google place photos everywhere (walks show their route drawing).
export const googlePhotosOn = process.env.NEXT_PUBLIC_GOOGLE_PHOTOS !== "off";
