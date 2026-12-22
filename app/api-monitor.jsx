"use client";

// Development only: what Google is costing this tab. Mode, calls per method against the live caps, refused calls,
// an estimated cost, and in mock mode any request that reached Google anyway (a leak: there should be none).
// A map load is counted in live mode; the map's own tiles aren't (they're part of it); the Cloud console and billing export are the record.

import { useEffect, useState } from "react";
import { DEV_CAPS, googleUsage, resetGoogleCalls } from "../lib/api-budget.mjs";
import { googleMode } from "../lib/google-maps.mjs";
import { MOCK_SCENARIOS, mockScenario, setMockScenario } from "../lib/google-mock.mjs";

const GOOGLE_HOST = /(^|\.)(googleapis\.com|gstatic\.com|googleusercontent\.com|maps\.google\.com)$/;
const isGoogle = url => { try { return GOOGLE_HOST.test(new URL(url).hostname); } catch { return false; } };
const money = n => n < 0.01 && n > 0 ? "<$0.01" : `$${n.toFixed(2)}`;

export function ApiMonitor() {
  const [usage, setUsage] = useState(googleUsage);
  const [open, setOpen] = useState(false);
  const [leaks, setLeaks] = useState([]);
  const [scenario, setScenario] = useState("normal");

  useEffect(() => {
    setScenario(mockScenario());
    const update = () => setUsage(googleUsage());
    window.addEventListener("routable-google-call", update);
    update();
    return () => window.removeEventListener("routable-google-call", update);
  }, []);

  useEffect(() => {
    if (googleMode !== "mock" || typeof PerformanceObserver === "undefined") return;
    const seen = entries => {
      const found = entries.map(entry => entry.name).filter(isGoogle);
      if (!found.length) return;
      console.error("Mock mode reached Google:", found);
      setLeaks(old => [...old, ...found]);
    };
    seen(performance.getEntriesByType("resource"));
    const observer = new PerformanceObserver(list => seen(list.getEntries()));
    observer.observe({ type: "resource", buffered: false });
    return () => observer.disconnect();
  }, []);

  const total = Object.values(usage.counts).reduce((sum, n) => sum + n, 0);
  const live = googleMode === "live";
  return <aside className={`api-monitor${leaks.length ? " has-leak" : ""}`} aria-label="Google API monitor (development)">
    <button type="button" className="api-monitor-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      Google {googleMode} · {total} {total === 1 ? "call" : "calls"} · {money(usage.cost)}{leaks.length ? ` · ${leaks.length} leaked` : ""}
    </button>
    {open && <div className="api-monitor-panel">
      <table>
        <thead><tr><th scope="col">Method</th><th scope="col">Calls</th>{live && <th scope="col">Cap</th>}</tr></thead>
        <tbody>{Object.keys(DEV_CAPS).map(method => <tr key={method} aria-current={usage.last === method || undefined}>
          <th scope="row">{method}</th><td>{usage.counts[method] ?? 0}</td>{live && <td>{DEV_CAPS[method]}</td>}
        </tr>)}</tbody>
      </table>
      <p>Refused by the cap: {usage.blocked}. Estimated cost after the free allowance: {money(usage.cost)}.</p>
      {googleMode === "mock" && <p>{leaks.length ? `Reached Google ${leaks.length} times in mock mode. See the console.` : "No requests to Google."}</p>}
      {googleMode === "mock" && <label className="api-monitor-scenario">Mock answers
        <select value={scenario} onChange={event => { setMockScenario(event.target.value); setScenario(event.target.value); }}>
          {MOCK_SCENARIOS.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>}
      <button type="button" className="inline-link" onClick={resetGoogleCalls}>Reset counts</button>
    </div>}
  </aside>;
}
