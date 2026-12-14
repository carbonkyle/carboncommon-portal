import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

// Address suggestions for the address fields (Google Places Autocomplete, Australia only, biased to Sydney).
// Needs GOOGLE_MAPS_KEY in Vercel with the Places API (New) turned on. Without it, fields work as plain text.
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') || '').trim();
  const session = request.nextUrl.searchParams.get('s') || undefined;
  const key = process.env.GOOGLE_MAPS_KEY;
  if (!key || q.length < 3) return NextResponse.json({ results: [] });
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ results: [] }, { status: 401 });

  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
    body: JSON.stringify({
      input: q,
      includedRegionCodes: ['au'],
      locationBias: { circle: { center: { latitude: -33.87, longitude: 151.21 }, radius: 50000 } },
      ...(session ? { sessionToken: session } : {}),
    }),
  });
  if (!res.ok) return NextResponse.json({ results: [] });
  const data = await res.json();
  type Sug = { placePrediction?: { text?: { text?: string }; structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } } } };
  const results = ((data.suggestions || []) as Sug[]).map((s) => {
    const p = s.placePrediction;
    const main = p?.structuredFormat?.mainText?.text || p?.text?.text || '';
    const rest = p?.structuredFormat?.secondaryText?.text || '';
    // "North Bondi NSW, Australia" → suburb "North Bondi"
    const suburb = rest.replace(/,?\s*Australia$/, '').replace(/\s+(NSW|VIC|QLD|SA|WA|TAS|ACT|NT)(\s+\d{4})?$/, '').trim();
    return { main, rest: rest.replace(/,?\s*Australia$/, ''), suburb, full: [main, rest.replace(/,?\s*Australia$/, '')].filter(Boolean).join(', ') };
  }).filter((r) => r.main);
  return NextResponse.json({ results });
}
