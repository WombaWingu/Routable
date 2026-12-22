// Looking after Community: reports waiting to be looked at, and deciding on them. The database lets in only the people
// its owner listed, whatever the app shows (supabase/migrations/20261222024546_moderation_workflow.sql).

const check = ({ data, error }) => { if (error) throw error; return data; };

/** How many reports are waiting; null when this isn't yours to look after, or can't be told (offline, not set up yet). */
export async function openReports(client) {
  const { data, error } = await client.rpc("open_reports");
  return error ? null : data ?? null;
}
/** which: "open" or "decided". */
export const reportCases = async (client, which) => check(await client.rpc("report_cases", { which }));
/** Hide what was reported, or keep it (which also puts it back). Reports newer than the ones you read stay open, and it's
 * refused (`outOfDate`) when someone else has decided since your page loaded. */
export const decideReport = async (client, item, hide, note = "") =>
  check(await client.rpc("decide_report", { kind: item.kind, target: item.target, hide, note: note.trim() || null, seen: item.last_at, decision: item.decision }));
/** Hold back the person who wrote it, or let them back. Reports about them that you haven't opened stay open. */
export const holdBack = async (client, item, hold, note = "") =>
  check(await client.rpc("decide_report", { kind: "person", target: item.person, hide: hold, note: note.trim() || null, seen: item.kind === "person" ? item.last_at : "-infinity", decision: item.person_decision }));
export const outOfDate = error => error?.code === "PT409";

export const caseName = item => item.name?.trim() || item.username || "Someone";
/** What a case is, and where it was said. */
export function caseWords(item) {
  const who = caseName(item);
  if (item.kind === "share") return { title: `${who}’s walk`, where: item.place === "public" ? "Shared with everyone" : item.place === "friends" ? "Shared with friends" : null };
  if (item.kind === "comment") return { title: `${who}’s comment`, where: item.place ? `On “${item.place}”` : null };
  if (item.kind === "message") return { title: `${who}’s message`, where: "In a walk’s conversation. The rest of it stays private." };
  return { title: `${who}’s page`, where: item.username ? `@${item.username}` : null };
}
