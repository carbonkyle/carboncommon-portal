import { NextResponse } from 'next/server';
import { getMe } from '@/lib/session';
import { metaReady, metaCheck, campaignIdOf, campaignStats, lastError } from '@/lib/meta';

// Team only: which ad accounts and pages the Meta token can reach, and optionally one campaign's numbers.
export async function GET(request: Request) {
  const me = await getMe();
  if (!me || me.role !== 'team') return NextResponse.json({ error: 'Team only' }, { status: 403 });
  if (!metaReady()) return NextResponse.json({ error: 'Add META_TOKEN in Vercel first.' }, { status: 503 });
  try {
    let out: Record<string, unknown> = {};
    try { out = await metaCheck(); } catch (e) { out.error = 'Ad accounts: ' + (e as Error).message; }
    const c = new URL(request.url).searchParams.get('campaign');
    if (c) {
      const id = campaignIdOf(c);
      out.campaign = id ? await campaignStats(id) : null;
      if (!out.campaign) out.campaignError = id ? `Meta said: ${lastError(id) || 'nothing came back for that campaign'}` : 'No campaign id found in that link.';
      else if (!(out.campaign as { impr: number }).impr) out.campaignError = 'Connected, but Meta shows no impressions for this campaign yet.';
    }
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
