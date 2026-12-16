import { NextResponse, type NextRequest } from 'next/server';
import { getMe } from '@/lib/session';
import { smsReady, sendSms, morningText } from '@/lib/sms';

// Team only: send the shoot-morning text to a number, as a test.
export async function POST(request: NextRequest) {
  const me = await getMe();
  if (!me || me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
  if (!smsReady()) return NextResponse.json({ error: 'Add SINCH_API_KEY and SINCH_API_SECRET in Vercel first.' }, { status: 503 });
  const { to } = (await request.json().catch(() => ({}))) as { to?: string };
  try {
    const soon = new Date(Date.now() + 3 * 3600e3).toISOString();
    await sendSms(to || '', morningText(me.name, '41 Cameron Street', soon));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
