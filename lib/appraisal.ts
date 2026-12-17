import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { ItemId } from './prices';

// The Listing Marketing Guide (appraisal document), built from Kyle's booklet pages.
// Pages 5 (price list) and 6 (digital campaign) have their prices removed from the artwork;
// this draws each agency's own prices back in, in the booklet's positions.
// Positions are in PDF points from the top-left of an A4 page (595.5 x 842.25), right edges of the price text.

type Spot = { id: ItemId; right: number; base: number; size: number; bold?: boolean; color: [number, number, number] };
const INK: [number, number, number] = [0.07, 0.07, 0.07];
const WHITE: [number, number, number] = [1, 1, 1];

const PAGE5: Spot[] = [
  { id: 'pm', right: 547.5, base: 150.1, size: 16.5, color: INK },
  { id: 'sm', right: 547.5, base: 199.25, size: 16.5, color: INK },
  { id: 'premium', right: 547.5, base: 248.4, size: 16.5, color: INK },
  { id: 'rental', right: 547.5, base: 297.5, size: 16.5, color: INK },
  { id: 'dusk', right: 282.8, base: 409.6, size: 12.75, color: INK },
  { id: 'iguide', right: 547.5, base: 409.6, size: 12.75, color: INK },
  { id: 'auction', right: 282.8, base: 456.1, size: 12.75, color: INK },
  { id: 'staging', right: 547.5, base: 456.1, size: 12.75, color: INK },
  { id: 'suite', right: 282.8, base: 502.6, size: 12.75, color: INK },
  { id: 'agentpics', right: 547.5, base: 502.6, size: 12.75, color: INK },
];
// Campaign prices sit left-aligned under each package name; `right` is the left edge here.
const PAGE6: Spot[] = [
  { id: 'launch', right: 61.5, base: 293.2, size: 27, bold: true, color: WHITE },
  { id: 'growth', right: 231.0, base: 293.2, size: 27, bold: true, color: WHITE },
  { id: 'max', right: 400.5, base: 293.2, size: 27, bold: true, color: INK },
];

const money = (n: number) => '$' + Math.round(n).toLocaleString('en-AU');
const dir = path.join(process.cwd(), 'assets', 'appraisal');

export async function buildAppraisal(prices: Record<ItemId, number>, agency?: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Listing Marketing Guide - Carbon Common');
  pdf.setAuthor('Carbon Common');
  pdf.setSubject(agency ? `Prepared for ${agency}` : 'Property media and advertising');
  const reg = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.5, H = 842.25;
  for (let i = 1; i <= 7; i++) {
    const img = await pdf.embedJpg(await readFile(path.join(dir, `p${i}.jpg`)));
    const page = pdf.addPage([W, H]);
    page.drawImage(img, { x: 0, y: 0, width: W, height: H });
    const spots = i === 5 ? PAGE5 : i === 6 ? PAGE6 : [];
    for (const s of spots) {
      const f = s.bold ? bold : reg, t = money(prices[s.id] ?? 0);
      const x = i === 6 ? s.right : s.right - f.widthOfTextAtSize(t, s.size);
      page.drawText(t, { x, y: H - s.base, size: s.size, font: f, color: rgb(...s.color) });
    }
  }
  return pdf.save();
}
