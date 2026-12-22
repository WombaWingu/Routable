// Three finished walks for a made-up guest, so Me and Your Boston have something in them, and a walk a made-up friend has shared.
const stop = (name, point) => ({ id: name, name, point });
const done = (id, title, area, walked, day) => ({ id, walkId: id, title, area, category: "Sights", completedAt: `${day}T17:00:00.000Z`, miles: 1.2, minutes: 40, stops: walked.length, walked, path: walked.map(item => item.point) });
export const COMPLETIONS = [
  done("w-harbor", "Harbor and Hanover", "North End", [stop("Christopher Columbus Park", [42.3613, -71.0513]), stop("Paul Revere Mall", [42.3656, -71.0535])], "2026-12-05"),
  done("w-back", "Copley and Newbury", "Back Bay", [stop("Copley Square", [42.3499, -71.0765]), stop("Newbury Street", [42.3509, -71.0810])], "2026-11-14"),
  done("w-common", "Common ground", "Beacon Hill", [stop("Boston Common", [42.3550, -71.0656]), stop("Acorn Street", [42.3577, -71.0688])], "2026-10-24"),
];
export const SHARED = { id: "8a6f0c2e-1b7d-4c55-9a3e-2f4d6b8c0e11", title: "Harbor afternoon", area: "Downtown", minutes: 25, stops: [{ placeId: "ChIJszVjRqJw44kR4cN4jvmDeEg", name: "Long Wharf", point: [42.3601, -71.0505] }, { placeId: "ChIJPw35rvp544kRmrF_tPSFoiI", name: "Christopher Columbus Park", point: [42.3615, -71.051] }] };
