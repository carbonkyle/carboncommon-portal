import { NextResponse } from 'next/server';
import { getMe } from '@/lib/session';
import { metaReady, metaCheck, campaignIdOf, campaignStats } from '@/lib/meta';

// Team only: which ad accounts and pages the Meta token can reach, and optionally one campaign's numbers.
export async function GET(request: Request) {
  const me = await getMe();
  if (!me || me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
  if (!metaReady()) return NextResponse.json({ error: 'Add META_TOKEN in Vercel first.' }, { status: 503 });
  try {
    const out: Record<string, unknown> = await metaCheck();
    const c = new URL(request.url).searchParams.get('campaign');
    if (c) {
      const id = campaignIdOf(c);
      out.campaign = id ? await campaignStats(id) : null;
      if (!out.campaign) out.campaignError = id ? 'Meta did not return that campaign. Check the token can see its ad account.' : 'No campaign id found in that link.';
    }
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
