import 'server-only';

// The emails agents get, all plain text from the studio Gmail. One place to change the wording.
const SIGN = ['', 'Thanks,', 'Carbon Common', '0478 107 244 · hello@carboncommon.com.au'];
const PORTAL = 'https://portal.carboncommon.com.au';
const hi = (name?: string) => `Hi${name ? ' ' + name.split(' ')[0] : ''},`;
const n = (v: number) => Math.round(v).toLocaleString('en-AU');
const join = (xs: string[]) => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
export const listingUrl = (id: string) => `${PORTAL}/#listing-${id}`;

export function bookedEmail(o: { agent?: string; addr: string; when: string; dusk?: string; pkg: string; extras: string[]; ads?: string; total: number | null; access?: string; id: string }) {
  return { subject: `Booking confirmed: ${o.addr}`, text: [hi(o.agent), '',
    `Your shoot at ${o.addr} is booked for ${o.when}.`, o.dusk ? `We come back for the dusk photos at about ${o.dusk}.` : '', '',
    `Package: ${o.pkg}${o.extras.length ? ' + ' + o.extras.join(', ') : ''}`, o.ads ? `Ads: ${o.ads} campaign, starting once you approve the ads` : '',
    o.access ? `Access: ${o.access}` : '', o.total != null ? `Total: $${n(o.total)} incl. GST` : '', '',
    'It is in your calendar, and we text you on the morning of the shoot. To move it, open the listing in the portal:', listingUrl(o.id), ...SIGN,
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n') };
}

/** One email for everything new on a listing, sent when the team clicks Notify. */
export function notifyEmail(o: { agent?: string; addr: string; review: string[]; ads: boolean; guide: boolean; id: string }) {
  const all = [...o.review.map((x) => x.toLowerCase().replace(' & drone', '')), ...(o.ads ? ['ads'] : [])], one = all.length === 1 && !/s$|&/.test(all[0]);
  return { subject: `${all.length ? 'Ready to review' : 'Your 3D tour is ready'}: ${o.addr}`, text: [hi(o.agent), '',
    all.length ? `The ${join(all)} for ${o.addr} ${one ? 'is' : 'are'} ready for you to review.` : '',
    o.guide ? `The iGUIDE 3D tour link${all.length ? '' : ` for ${o.addr}`} is ready to copy into your listing.` : '', '',
    all.length ? 'Have a look, then approve or ask for a change in the portal:' : 'Find it in the portal:', listingUrl(o.id), '',
    o.ads ? 'Once you approve the ads, they go live as soon as Meta signs off, usually within a day.' : '',
    o.review.length ? 'Anything you don’t answer within 2 business days is approved for you.' : '', ...SIGN,
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n') };
}

export function liveEmail(o: { agent?: string; addr: string; tier?: string; end?: string | null; id: string }) {
  return { subject: `Your ads are live: ${o.addr}`, text: [hi(o.agent), '',
    `The ${o.tier ? o.tier + ' ' : ''}campaign for ${o.addr} is live on Facebook and Instagram${o.end ? `, running until ${o.end}` : ''}.`, '',
    'Watch the views, reach and clicks build in the portal, and download a vendor report each week to pass on:', listingUrl(o.id), ...SIGN].join('\n') };
}

export function finalEmail(o: { agent?: string; addr: string; impr: number; reach: number; clicks: number; enq: number; id: string }) {
  return { subject: `Final campaign report: ${o.addr}`, text: [hi(o.agent), '',
    `The campaign for ${o.addr} has finished. Here is how it went:`, '',
    `Times shown: ${n(o.impr)}`, `People reached: ${n(o.reach)}`, `Clicks: ${n(o.clicks)}`, o.enq ? `Enquiries: ${n(o.enq)}` : '', '',
    'Download the full report to pass on to your vendor:', `${PORTAL}/api/report?job=${o.id}&week=all`, '',
    'Or see it all in the portal:', listingUrl(o.id), ...SIGN].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n') };
}
