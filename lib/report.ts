import { PDFDocument, StandardFonts, rgb, pushGraphicsState, popGraphicsState, rectangle, clip, endPath, type PDFFont, type PDFPage } from 'pdf-lib';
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
  p.drawCircle({ x: M + 5.5, y: y - 15.5, size: 5.5, color: INK });
  p.drawCircle({ x: M + 18.5, y: y - 2.5, size: 5.5, color: INK });
  p.drawText('carbon common', { x: M + 32, y: y - 15, size: 15, font: disp, color: INK });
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

  // daily chart
  if (d.days.length) {
    p.drawText('Times shown each day', { x: M, y: y - 10, size: 9.5, font: bold, color: INK });
    y -= 24;
    const chH = 92, slots = Math.max(d.days.length, 7), sw = CW / slots, mx = Math.max(...d.days.map((x) => x.impr), 1);
    p.drawLine({ start: { x: M, y: y - chH }, end: { x: M + CW, y: y - chH }, thickness: 0.6, color: LINE });
    d.days.forEach((x, i) => {
      const h = Math.max(4, (x.impr / mx) * (chH - 22)), bx = M + i * sw + sw * 0.18, bwid = sw * 0.64;
      rrect(p, bx, y - chH, bwid, h, Math.min(5, bwid / 2), x.impr === mx ? SAGE : SAGE_LT);
      const v = n(x.impr), vs = 8;
      p.drawText(v, { x: bx + bwid / 2 - reg.widthOfTextAtSize(v, vs) / 2, y: y - chH + h + 4, size: vs, font: reg, color: x.impr === mx ? INK : MUTE });
      const dt = new Date(x.d + 'T00:00:00'), dl = slots > 10 ? String(dt.getDate()) : `${DOW[dt.getDay()]} ${dt.getDate()}`;
      p.drawText(dl, { x: bx + bwid / 2 - reg.widthOfTextAtSize(dl, 8) / 2, y: y - chH - 13, size: 8, font: reg, color: MUTE });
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

  // footer
  const f1 = `Prepared for ${d.agent || d.agency} by Carbon Common`, f2 = 'hello@carboncommon.com.au  ·  0478 107 244  ·  carboncommon.com.au';
  p.drawLine({ start: { x: M, y: M + 26 }, end: { x: W - M, y: M + 26 }, thickness: 0.6, color: LINE });
  p.drawText(f1, { x: M, y: M + 10, size: 8.5, font: reg, color: MUTE });
  p.drawText(f2, { x: W - M - reg.widthOfTextAtSize(f2, 8.5), y: M + 10, size: 8.5, font: reg, color: MUTE });

  return pdf.save();
}
