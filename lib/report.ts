import { PDFDocument, StandardFonts, LineCapStyle, rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { RODNEY_TTF } from './font-rodney';

// The weekly vendor report: one A4 page the agent can download and pass on to the vendor.

export type ReportData = {
  addr: string; sub: string; agent: string; agency: string;
  tier: { name: string; target: number };
  label: string;               // "Week 2" or "Whole campaign"
  range: string;               // "15 – 21 Dec 2026"
  period: { impr: number; reach: number; clicks: number; enq: number };
  toDate: { impr: number; reach: number; clicks: number; enq: number } | null;   // null on the whole-campaign report
  days: { d: string; impr: number }[];
  trend?: { d: string; impr: number }[];   // every day from the first day of ads to the end of this period, for the running total
  photo?: Uint8Array | null;   // a JPEG of the home
  ended: boolean;
};

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex('#1D1D1B'), MUTE = hex('#76766F'), LINE = hex('#E4E2DC'), CARD = hex('#F6F5F1'), SAGE = hex('#9CAF88'), SAGE_LT = hex('#DCE4D3'), SAGE_DK = hex('#5F7A4B');
const n = (v: number) => Math.round(v).toLocaleString('en-AU');
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function fit(font: PDFFont, text: string, size: number, max: number) {
  let s = size;
  while (s > 8 && font.widthOfTextAtSize(text, s) > max) s -= 0.5;
  return s;
}
function wrap(font: PDFFont, text: string, size: number, max: number) {
  const out: string[] = []; let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (font.widthOfTextAtSize(t, size) > max && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function rrect(p: PDFPage, x: number, y: number, w: number, h: number, r: number, color = CARD) {
  const path = `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 0 ${h - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
  p.drawSvgPath(path, { x, y: y + h, color });   // svg y runs down from (x, y+h)
}

export async function buildReport(d: ReportData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Vendor report, ${d.addr} – ${d.label}`); pdf.setAuthor('Carbon Common'); pdf.setCreator('Carbon Common Portal');
  const disp = await pdf.embedFont(Buffer.from(RODNEY_TTF, 'base64'), { subset: true });
  const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, M = 44, CW = W - M * 2;
  const p = pdf.addPage([W, H]);
  let y = H - M;

  // header: the two-dot mark, studio name, report label
  // the two-dot mark on its own (circles of r 9.15 in a 40 box, scaled to 24pt)
  const mk = 24 / 40;
  p.drawCircle({ x: M + 9.15 * mk, y: y - 30.85 * mk, size: 9.15 * mk, color: INK });
  p.drawCircle({ x: M + 30.85 * mk, y: y - 9.15 * mk, size: 9.15 * mk, color: INK });
  const lab = d.ended && !d.toDate ? 'Final vendor report' : 'Vendor report';
  const LAB = lab.toUpperCase();
  p.drawText(LAB, { x: W - M - reg.widthOfTextAtSize(LAB, 8.5), y: y - 13, size: 8.5, font: reg, color: MUTE });
  y -= 44;

  // photo of the home
  if (d.photo) {
    try {
      const img = await pdf.embedJpg(d.photo);
      const ph = 210, sc = Math.max(CW / img.width, ph / img.height), iw = img.width * sc, ih = img.height * sc;
      // crop to the frame
      p.pushOperators(pushGraphicsState(), rectangle(M, y - ph, CW, ph), clip(), endPath());
      p.drawImage(img, { x: M + (CW - iw) / 2, y: y - ph + (ph - ih) / 2, width: iw, height: ih });
      p.pushOperators(popGraphicsState());
      y -= ph + 24;
    } catch { /* no photo then */ }
  }

  // address and period
  const as = fit(disp, d.addr, 30, CW);
  p.drawText(d.addr, { x: M, y: y - as, size: as, font: disp, color: INK });
  y -= as + 10;
  p.drawText(`${d.sub}  ·  ${d.label}, ${d.range}`, { x: M, y: y - 11, size: 11, font: reg, color: MUTE });
  y -= 28;

  // the period's numbers
  const k = [[n(d.period.impr), 'Times shown'], [n(d.period.reach), 'People reached'], [n(d.period.clicks), 'Clicks to the listing']] as [string, string][];
  if (d.period.enq) k.push([n(d.period.enq), 'Buyer enquiries']);
  const gap = 10, bw = (CW - gap * (k.length - 1)) / k.length, bh = 72;
  k.forEach(([v, l], i) => {
    const x = M + i * (bw + gap);
    rrect(p, x, y - bh, bw, bh, 12);
    p.drawText(v, { x: x + 14, y: y - 38, size: fit(disp, v, 26, bw - 28), font: disp, color: INK });
    p.drawText(l.toUpperCase(), { x: x + 14, y: y - 58, size: 7.5, font: reg, color: MUTE });
  });
  y -= bh + 22;

  // sentence the vendor can read at a glance
  const when = d.toDate ? 'this week' : 'over the campaign';
  const line = `Your home was shown ${n(d.period.impr)} times to ${n(d.period.reach)} people across Sydney ${when}. ${n(d.period.clicks)} ${d.period.clicks === 1 ? 'person' : 'people'} clicked through to the listing.${d.period.enq ? ` ${n(d.period.enq)} buyers sent an enquiry through the ad form.` : ''}`;
  for (const l of wrap(reg, line, 11.5, CW)) { p.drawText(l, { x: M, y: y - 12, size: 11.5, font: reg, color: INK }); y -= 17; }
  y -= 16;

  // running total from the first day of ads, each day adding to the last; this period's days are the darker stretch
  const tr = d.trend && d.trend.length ? d.trend : d.days;
  if (tr.length) {
    let run = 0; const cum = tr.map((x) => (run += x.impr)), from = Math.max(0, tr.length - d.days.length);
    p.drawText('Total times shown since the ads went live', { x: M, y: y - 10, size: 9.5, font: bold, color: INK });
    y -= 24;
    const chH = 112, L = M, iw = CW, last = cum[cum.length - 1];
    const tgt = d.tier.target && last >= d.tier.target * 0.4 ? d.tier.target : 0;   // the target line, once it's within reach
    const top = Math.max(last, tgt) * 1.14 || 1, bottom = y - chH;
    const X = (i: number) => L + 14 + (cum.length === 1 ? (iw - 28) / 2 : (i / (cum.length - 1)) * (iw - 28));
    const Y = (v: number) => bottom + (v / top) * (chH - 16);
    [0.25, 0.5, 0.75].forEach((g) => p.drawLine({ start: { x: L, y: bottom + g * (chH - 16) }, end: { x: L + iw, y: bottom + g * (chH - 16) }, thickness: 0.4, color: hex('#EFEDE8') }));
    p.drawLine({ start: { x: L, y: bottom }, end: { x: L + iw, y: bottom }, thickness: 0.6, color: LINE });
    if (tgt) {
      const ty = Y(tgt);
      p.drawLine({ start: { x: L, y: ty }, end: { x: L + iw, y: ty }, thickness: 0.7, color: SAGE_DK, dashArray: [3, 3], opacity: 0.6 });
      p.drawText(`${n(tgt)} target`, { x: L, y: ty + 4, size: 7.5, font: reg, color: SAGE_DK });
    }
    const pts = cum.map((v, i) => [X(i), Y(v)] as [number, number]);
    const sv = (px: number, py: number) => `${(px - L).toFixed(2)} ${(bottom + chH - py).toFixed(2)}`;
    const pathOf = (a: number, z: number) => pts.slice(a, z + 1).map(([px, py], i) => `${i ? 'L' : 'M'} ${sv(px, py)}`).join(' ');
    const areaOf = (a: number, z: number) => `${pathOf(a, z)} L ${sv(pts[z][0], bottom)} L ${sv(pts[a][0], bottom)} Z`;
    const end = pts.length - 1, opt = { x: L, y: bottom + chH };
    if (from > 0) {
      p.drawSvgPath(areaOf(0, from), { ...opt, color: SAGE, opacity: 0.08 });
      p.drawSvgPath(pathOf(0, from), { ...opt, borderColor: SAGE, borderWidth: 1.4, borderLineCap: LineCapStyle.Round });
    }
    p.drawSvgPath(areaOf(from, end), { ...opt, color: SAGE, opacity: 0.2 });
    p.drawSvgPath(pathOf(from, end), { ...opt, borderColor: SAGE_DK, borderWidth: 1.8, borderLineCap: LineCapStyle.Round });
    const every = Math.ceil(cum.length / 8), labelVals = cum.length <= 8;
    pts.forEach(([px, py], i) => {
      const mine = i >= from, isEnd = i === end;
      if (mine || cum.length <= 14) p.drawCircle({ x: px, y: py, size: isEnd ? 3.4 : mine ? 2.4 : 1.8, color: rgb(1, 1, 1), borderColor: mine ? SAGE_DK : SAGE, borderWidth: mine ? 1.4 : 1 });
      if (isEnd || (labelVals && mine) || (i === from && from > 0)) {
        const v = n(cum[i]), vs = isEnd ? 9 : 7.5, f = isEnd ? bold : reg, w = f.widthOfTextAtSize(v, vs);
        p.drawText(v, { x: Math.min(Math.max(px - w / 2, L), L + iw - w), y: py + 7, size: vs, font: f, color: isEnd ? INK : MUTE });
      }
      if (i % every === 0 || isEnd) {
        const dt = new Date(tr[i].d + 'T00:00:00'), dl = cum.length > 10 ? `${dt.getDate()}/${dt.getMonth() + 1}` : `${DOW[dt.getDay()]} ${dt.getDate()}`;
        const w = reg.widthOfTextAtSize(dl, 8);
        p.drawText(dl, { x: Math.min(Math.max(px - w / 2, L), L + iw - w), y: bottom - 13, size: 8, font: reg, color: i >= from ? INK : MUTE });
      }
    });
    y -= chH + 30;
  }

  // campaign to date against the tier's minimum views
  const tot = d.toDate || d.period;
  const pc = d.tier.target ? Math.min(1, tot.impr / d.tier.target) : 0;
  p.drawText(d.toDate ? 'Campaign to date' : `${d.tier.name} campaign`, { x: M, y: y - 10, size: 9.5, font: bold, color: INK });
  const right = `${n(tot.impr)} of at least ${n(d.tier.target)} views`;
  p.drawText(right, { x: W - M - reg.widthOfTextAtSize(right, 9.5), y: y - 10, size: 9.5, font: reg, color: MUTE });
  y -= 22;
  rrect(p, M, y - 7, CW, 7, 3.5, hex('#EDEBE6'));
  if (pc > 0) rrect(p, M, y - 7, Math.max(7, CW * pc), 7, 3.5, pc >= 1 ? SAGE_DK : SAGE);
  y -= 22;
  if (d.toDate) {
    const s = `${n(d.toDate.reach)} people reached and ${n(d.toDate.clicks)} clicks to the listing since the ads went live.`;
    p.drawText(s, { x: M, y: y - 10, size: 9.5, font: reg, color: MUTE });
  }

  // footer: contact line, then the disclaimer in small grey type
  const DISC = 'Figures are supplied by Meta (Facebook and Instagram) and reported as received. They are Meta\'s estimates, may be revised, and are not a guarantee of buyer interest or sale outcome. This report is general information only. To the extent permitted by law, Carbon Common is not liable for reliance on it. Prepared for the vendor and their agent only.';
  const ds = 6.5, dl = wrap(reg, DISC, ds, CW), dh = dl.length * 8.6, base = 26;
  dl.forEach((l, i) => p.drawText(l, { x: M, y: base + dh - 8.6 * (i + 1) + 2, size: ds, font: reg, color: hex('#9A9A93') }));
  const fy = base + dh + 10;
  const f1 = `Prepared for ${d.agent || d.agency} by Carbon Common`, f2 = 'hello@carboncommon.com.au  ·  0478 107 244  ·  carboncommon.com.au';
  p.drawLine({ start: { x: M, y: fy + 16 }, end: { x: W - M, y: fy + 16 }, thickness: 0.6, color: LINE });
  p.drawText(f1, { x: M, y: fy, size: 8.5, font: reg, color: MUTE });
  p.drawText(f2, { x: W - M - reg.widthOfTextAtSize(f2, 8.5), y: fy, size: 8.5, font: reg, color: MUTE });

  return pdf.save();
}
