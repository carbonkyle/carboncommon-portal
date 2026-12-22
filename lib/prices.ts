// Carbon Common price lists, incl. GST (Kyle, 14 Dec 2026). Zone 1 / 2 / 3 = index 0 / 1 / 2.
// Zones are internal: agents never see which list they're on, only the resolved prices.
export type ItemId =
  | 'pm' | 'sm' | 'premium' | 'rental' | 'video'
  | 'suite' | 'agentpics'
  | 'launch' | 'growth' | 'max'
  | 'dusk' | 'iguide' | 'auction' | 'staging';

export const ITEMS: { id: ItemId; name: string; group: string; price: number | [number, number, number]; unit?: string; teamOnly?: boolean }[] = [
  { id: 'pm', name: 'Essentials', group: 'Media', price: [750, 900, 1200] },
  { id: 'sm', name: 'Sales Marketing', group: 'Media', price: [1350, 1650, 2100] },
  { id: 'premium', name: 'Premium Listing', group: 'Media', price: [2900, 3600, 4550] },
  { id: 'rental', name: 'Rental', group: 'Media', price: 200 },
  // Video only: booked by the team in the back end, never by agents. Default = Sales Marketing minus Essentials in each zone (Kyle, 22 Dec).
  { id: 'video', name: 'Video only', group: 'Media', price: [600, 750, 900], teamOnly: true },
  { id: 'suite', name: 'Social suite', group: 'Socials', price: 450 },
  { id: 'agentpics', name: 'Agent photos at the listing', group: 'Socials', price: 150 },
  { id: 'launch', name: 'Launch campaign', group: 'Ads', price: 550 },
  { id: 'growth', name: 'Growth campaign', group: 'Ads', price: 1600 },
  { id: 'max', name: 'Max campaign', group: 'Ads', price: 3300 },
  { id: 'dusk', name: 'Dusk', group: 'Add-ons', price: [300, 350, 450] },
  { id: 'iguide', name: 'iGUIDE 3D tour', group: 'Add-ons', price: 400 },
  { id: 'auction', name: 'Auction video', group: 'Add-ons', price: 400 },
  { id: 'staging', name: 'Virtual staging', group: 'Add-ons', price: 50, unit: 'a room' },
];

export const ZONES = ['Zone 1', 'Zone 2', 'Zone 3'] as const;

export function listPrice(id: ItemId, zone: number): number {
  const it = ITEMS.find((x) => x.id === id)!;
  return Array.isArray(it.price) ? it.price[Math.min(Math.max(zone, 0), 2)] : it.price;
}

/** Prices for one client: their own set price where they have one, otherwise their zone's list price. */
export function clientPrices(zone: number, rates: Partial<Record<ItemId, number>> | null | undefined): Record<ItemId, number> {
  const out = {} as Record<ItemId, number>;
  for (const it of ITEMS) {
    const r = rates?.[it.id];
    out[it.id] = typeof r === 'number' && r >= 0 ? r : listPrice(it.id, zone);
  }
  return out;
}

export type Rates = Partial<Record<ItemId, number>>;
/** One agent's own prices on top of their agency's. agentRates is keyed by lower-case email (agencies.details.agentRates). */
export function ratesFor(agencyRates: Rates | Record<string, number> | null | undefined, agentRates: Record<string, Rates> | null | undefined, email: string | null | undefined): Rates {
  const own = email ? agentRates?.[email.trim().toLowerCase()] : undefined;
  return { ...(agencyRates || {}), ...(own || {}) } as Rates;
}
