import 'server-only';

// Xero: sales invoices for the office growth board, read with a Xero "custom connection"
// (one organisation, machine to machine, no sign-in screen). Read only.
// Env: XERO_CLIENT_ID, XERO_CLIENT_SECRET, optional XERO_SCOPES (defaults below).

export const xeroReady = () => Boolean(process.env.XERO_CLIENT_ID && process.env.XERO_CLIENT_SECRET);

const SCOPES = process.env.XERO_SCOPES || 'accounting.invoices.read';
let token: { value: string; until: number } | null = null;
let tenant: string | null = process.env.XERO_TENANT_ID || null;

async function accessToken(): Promise<string> {
  if (token && token.until > Date.now() + 60_000) return token.value;
  const basic = Buffer.from(`${process.env.XERO_CLIENT_ID}:${process.env.XERO_CLIENT_SECRET}`).toString('base64');
  const r = await fetch('https://identity.xero.com/connect/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: SCOPES }),
    cache: 'no-store',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`Xero sign-in failed: ${j.error || r.status}`);
  token = { value: j.access_token, until: Date.now() + (Number(j.expires_in) || 1800) * 1000 };
  return token.value;
}

async function tenantId(at: string): Promise<string | null> {
  if (tenant) return tenant;
  const r = await fetch('https://api.xero.com/connections', { headers: { Authorization: `Bearer ${at}` }, cache: 'no-store' });
  if (!r.ok) return null;
  const list = (await r.json()) as { tenantId: string }[];
  tenant = list[0]?.tenantId || null;
  return tenant;
}

export type BoardInvoice = {
  invoice_number: string; invoice_date: string; due_date: string; status: string;
  contact: { name: string };
  line_items: { description: string; item_code: string; line_amount_net_base_currency: number }[];
};

type XLine = { Description?: string; ItemCode?: string; LineAmount?: number; TaxAmount?: number };
type XInv = { InvoiceNumber?: string; DateString?: string; DueDateString?: string; Status: string; LineAmountTypes?: string; Contact?: { Name?: string }; LineItems?: XLine[]; CurrencyRate?: number };

/** Authorised and paid sales invoices issued on or after `from` (YYYY-MM-DD), with their lines, amounts ex GST. */
export async function salesInvoices(from: string): Promise<BoardInvoice[]> {
  const at = await accessToken();
  const tid = await tenantId(at);
  const [y, m, d] = from.split('-').map(Number);
  const out: BoardInvoice[] = [];
  for (let page = 1; page <= 30; page++) {
    const q = new URLSearchParams({
      where: `Type=="ACCREC" AND Date>=DateTime(${y},${m},${d})`,
      Statuses: 'AUTHORISED,PAID',
      page: String(page),
      pageSize: '100',
    });
    const r = await fetch(`https://api.xero.com/api.xro/2.0/Invoices?${q}`, {
      headers: { Authorization: `Bearer ${at}`, Accept: 'application/json', ...(tid ? { 'Xero-tenant-id': tid } : {}) },
      cache: 'no-store',
    });
    if (!r.ok) throw new Error(`Xero ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const list = ((await r.json()).Invoices || []) as XInv[];
    for (const inv of list) {
      const rate = Number(inv.CurrencyRate) || 1;
      out.push({
        invoice_number: inv.InvoiceNumber || '',
        invoice_date: (inv.DateString || '').slice(0, 10),
        due_date: (inv.DueDateString || '').slice(0, 10),
        status: inv.Status,
        contact: { name: inv.Contact?.Name || '' },
        line_items: (inv.LineItems || []).map((li) => {
          const amt = Number(li.LineAmount) || 0, tax = Number(li.TaxAmount) || 0;
          const net = inv.LineAmountTypes === 'Inclusive' ? amt - tax : amt;
          return { description: li.Description || '', item_code: li.ItemCode || '', line_amount_net_base_currency: Math.round((net / rate) * 100) / 100 };
        }),
      });
    }
    if (list.length < 100) break;
  }
  return out;
}
