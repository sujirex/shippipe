/** Diagram parts shared by tool pages, system pages and the project overview. */
import { f } from './format';
import { svg, tag, text, line as ln, circle } from './svg';
import { axes, plot, sx, sy, nice, type Axes } from './charts';
import { systemCurve, centrifugalCurve } from './hydraulics';

/** Pipe cross-section */
export function crossSection(cx: number, cy: number, R: number, od: number, wall: number, label: string, fill = 'fluid') {
  const r = R * ((od - 2 * wall) / od);
  return circle(cx, cy, R, 'body') + circle(cx, cy, r, fill) +
    ln(cx - R - 8, cy, cx + R + 8, cy, 'axis') + ln(cx, cy - R - 8, cx, cy + R + 8, 'axis') +
    text(cx, cy + 4, label, 'mono mid');
}

export function pumpChart(W: number, H: number, Qd: number, Hd: number, Hs: number, pd: boolean, tags = true) {
  const a: Axes = { x0: 60, y0: 34, w: W - 90, h: H - 84, xmax: nice(Qd * 1.6), ymax: nice(Math.max(Hd * 1.35, Hs + 1)) };
  let b = axes(a, 'flow Q, m³/h', 'head H, m', (x) => f(x, x < 10 ? 1 : 0));
  const sys = systemCurve(Hs, Qd, Hd);
  b += plot(a, sys, 0, a.xmax, 'curve2');
  if (pd) b += `<line x1="${sx(a, Qd * 1.02).toFixed(1)}" y1="${sy(a, 0).toFixed(1)}" x2="${sx(a, Qd).toFixed(1)}" y2="${sy(a, a.ymax).toFixed(1)}" class="curve"/>`;
  else { const c = centrifugalCurve(Qd, Hd); b += plot(a, c.at, 0, Math.min(c.Qmax, a.xmax), 'curve'); }
  b += ln(a.x0, sy(a, Hs), a.x0 + a.w, sy(a, Hs), 'soft') + text(a.x0 + 6, sy(a, Hs) - 6, `static ${f(Hs, 1)} m`, 'legend');
  const X = sx(a, Qd), Y = sy(a, Hd);
  b += ln(X, Y, X, a.y0 + a.h, 'soft') + ln(a.x0, Y, X, Y, 'soft');
  b += circle(X, Y, 6, 'duty') + text(X + 10, Y - 10, `${f(Qd, 1)} m³/h · ${f(Hd, 1)} m`, 'mono');
  b += `<g class="legend-box"><line x1="${a.x0 + a.w - 170}" y1="${a.y0 + 14}" x2="${a.x0 + a.w - 150}" y2="${a.y0 + 14}" class="curve"/>${text(a.x0 + a.w - 145, a.y0 + 18, pd ? 'pump (PD)' : 'pump (typical)', 'legend')}` +
    `<line x1="${a.x0 + a.w - 170}" y1="${a.y0 + 32}" x2="${a.x0 + a.w - 150}" y2="${a.y0 + 32}" class="curve2"/>${text(a.x0 + a.w - 145, a.y0 + 36, 'system curve', 'legend')}</g>`;
  if (tags) b += tag(1, X, a.y0 + a.h + 2) + tag(2, a.x0 + 20, sy(a, Hs) + 14);
  return svg(W, H, 'Pump curve, system curve and duty point', b);
}

