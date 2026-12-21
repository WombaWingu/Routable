// Tester codes for the pilot (decision 19): 10 random lowercase letters, about 47 bits, so nobody joins a tester by
// guessing a code. No names: which code is whose stays in the team's tester sheet.
//   node scripts/tester-codes.mjs 12   prints 12 codes and the insert for analytics.pilot_testers (the lead runs it,
//                                      after the founder's yes; it writes to production)

/** One code, from crypto.getRandomValues; bytes of 234 and above are skipped so no letter is favoured (234 = 9 × 26). */
export function testerCode() {
  let code = "";
  while (code.length < 10) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) if (byte < 234 && code.length < 10) code += String.fromCharCode(97 + (byte % 26));
  }
  return code;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = Number(process.argv[2] ?? 1);
  if (!Number.isInteger(n) || n < 1 || n > 500) { console.error("Usage: node scripts/tester-codes.mjs <how many, 1–500>"); process.exit(1); }
  const codes = new Set();
  while (codes.size < n) codes.add(testerCode());
  console.log([...codes].join("\n"));
  console.log(`\ninsert into analytics.pilot_testers (code, joined_on) values\n${[...codes].map(c => `  ('${c}', (now() at time zone 'America/New_York')::date)`).join(",\n")};`);
}
