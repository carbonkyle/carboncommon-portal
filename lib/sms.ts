import 'server-only';

/* Sinch Engage (formerly MessageMedia), Australian endpoint. Keys live in Vercel: SINCH_API_KEY, SINCH_API_SECRET, SMS_FROM. */
export const smsReady = () => Boolean(process.env.SINCH_API_KEY && process.env.SINCH_API_SECRET);

/** 0412 345 678 / +61 412 345 678 / 61412345678 → +61412345678 (Australian mobiles only). */
export function auMobile(raw: string): string | null {
  const d = (raw || '').replace(/[^\d+]/g, '');
  const m = /^(?:\+?61|0)(4\d{8})$/.exec(d);
  return m ? '+61' + m[1] : null;
}

export async function sendSms(to: string, content: string) {
  if (!smsReady()) throw new Error('SMS is not connected yet');
  const num = auMobile(to);
  if (!num) throw new Error(`Not an Australian mobile: ${to}`);
  const from = (process.env.SMS_FROM || '').trim();
  const auth = Buffer.from(`${process.env.SINCH_API_KEY}:${process.env.SINCH_API_SECRET}`).toString('base64');
  const r = await fetch('https://au.app.api.sinch.com/v1/messages', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ messages: [{ content, destination_number: num, format: 'SMS', ...(from ? { source_number: from, source_number_type: /^\+?\d+$/.test(from) ? 'INTERNATIONAL' : 'ALPHANUMERIC' } : {}) }] }),
  });
  if (!r.ok) throw new Error(`Sinch ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

const first = (name: string) => (name || '').trim().split(/\s+/)[0] || 'there';
export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-AU', { timeZone: 'Australia/Sydney', hour: 'numeric', minute: '2-digit' }).replace(' ', '').toLowerCase();
export function morningText(agent: string, addr: string, startIso: string) {
  return `Morning ${first(agent)}, Carbon Common here. We're shooting ${addr} today at ${timeOf(startIso)}. Any changes, call Kyle on 0478 107 244.`;
}
