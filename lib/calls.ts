import 'server-only';
import { googleAccessToken } from './google';

// The agency call list (Google Sheet "Carbon Common Call Lists") for the office growth board.
// Read with the portal's connected Google account (Drive scope). Read only.
export const CALL_SHEET_ID = process.env.CALL_LIST_SHEET_ID || '1Oz6Nv30JlGvmfjHzxZ6zTkBPKXSr2RRTxPpiJk7SumA';

export type CallRow = {
  week: number; list: 'Residential' | 'Commercial'; area: string; priority: number; agency: string; suburb: string;
  phone: string; contact: string; stage: string; followUp: string | null; lastContact: string | null; relationship: string;
};
export type CallPlanWeek = { week: number; starts: string | null; list: string; area: string; suburbs: string; calls: number };
export type CallData = { firstDay: string | null; weeks: CallPlanWeek[]; rows: CallRow[] };

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** "Tue 19 Jan 2027", "19/01/2027", "2027-01-19" or "19 Jan" (year taken from `year`) to YYYY-MM-DD. */
function toIso(v: string | undefined, year?: number): string | null {
  const s = (v || '').trim(); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s*(\d{4})?/);
  if (m && MONTHS[m[2].toLowerCase()]) { const y = m[3] ? Number(m[3]) : year; if (!y) return null; return `${y}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}

async function readTabs(tabs: string[], token: string): Promise<Record<string, string[][]>> {
  // Sheets API first; if it isn't switched on for the Google project, fall back to the sheet's CSV export per tab.
  const q = new URLSearchParams({ valueRenderOption: 'FORMATTED_VALUE' });
  tabs.forEach((t) => q.append('ranges', `'${t}'!A1:Z400`));
  const r = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${CALL_SHEET_ID}/values:batchGet?${q}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (r.ok) {
    const j = (await r.json()) as { valueRanges: { values?: string[][] }[] };
    return Object.fromEntries(tabs.map((t, i) => [t, j.valueRanges[i]?.values || []]));
  }
  const out: Record<string, string[][]> = {};
  for (const t of tabs) {
    const c = await fetch(`https://docs.google.com/spreadsheets/d/${CALL_SHEET_ID}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(t)}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    if (!c.ok) throw new Error(`Call list not readable (Sheets ${r.status}, export ${c.status})`);
    out[t] = parseCsv(await c.text());
  }
  return out;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export async function callList(): Promise<CallData> {
  const token = await googleAccessToken();
  if (!token) throw new Error('Google not connected');
  const tabs = await readTabs(['Call Plan', 'Residential', 'Commercial'], token);
  const plan = tabs['Call Plan'];
  const firstRow = plan.find((r) => (r[0] || '').trim().toLowerCase() === 'first call day');
  const firstDay = toIso(firstRow?.slice(1).find((c) => c && c.trim()));
  const year = firstDay ? Number(firstDay.slice(0, 4)) : undefined;
  const hdr = plan.findIndex((r) => (r[0] || '').trim() === 'Week' && (r[1] || '').trim() === 'Starts');
  const weeks: CallPlanWeek[] = [];
  if (hdr >= 0) for (const r of plan.slice(hdr + 1)) {
    const w = Number(r[0]); if (!w) continue;
    weeks.push({ week: w, starts: toIso(r[1], year), list: r[2] || '', area: r[3] || '', suburbs: r[4] || '', calls: Number(r[5]) || 0 });
  }
  const rows: CallRow[] = [];
  for (const list of ['Residential', 'Commercial'] as const) {
    const t = tabs[list]; const h = (t[0] || []).map((x) => x.trim());
    const col = (name: string) => h.indexOf(name);
    const ix = { week: col('Week'), area: col('Call area'), pri: col('Priority'), agency: col('Agency'), sub: col('Suburb'), phone: col('Office phone'),
      contact: col('Contact name'), stage: col('Stage'), last: col('Last contact'), next: col('Next follow-up'), rel: col('Relationship') };
    for (const r of t.slice(1)) {
      const agency = (r[ix.agency] || '').trim(); if (!agency) continue;
      rows.push({
        week: Number(r[ix.week]) || 0, list, area: r[ix.area] || '', priority: Number(r[ix.pri]) || 999, agency, suburb: r[ix.sub] || '',
        phone: r[ix.phone] || '', contact: ix.contact >= 0 ? r[ix.contact] || '' : '', stage: (r[ix.stage] || 'Not started').trim(),
        followUp: ix.next >= 0 ? toIso(r[ix.next], year) : null, lastContact: ix.last >= 0 ? toIso(r[ix.last], year) : null,
        relationship: ix.rel >= 0 ? r[ix.rel] || '' : '',
      });
    }
  }
  return { firstDay, weeks, rows };
}
