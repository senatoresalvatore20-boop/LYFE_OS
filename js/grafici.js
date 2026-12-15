// Grafici SVG leggeri, pensati per lo schermo del telefono.
// Asse X = date (AAAA-MM-GG). Tocca il grafico per leggere i valori di un giorno.

import { diffGiorni, addGiorni, fmtGM, fmtNum, esc } from './util.js';

/**
 * cfg = {
 *   da, a: date estreme (AAAA-MM-GG)
 *   serie: [{ nome, punti: [{x, y}], tipo: 'linea'|'punti'|'barre', classe, fmt }]
 *   fascia: [{x, lo, hi}]       (opzionale) banda di normalità
 *   soglie: [{y, etichetta}]    (opzionale) linee orizzontali
 *   altezza, yMin, yMax, fmtY, zero (asse Y da 0)
 * }
 */
export function disegna(el, cfg) {
  el._cfg = cfg;
  const W = Math.max(260, Math.round(el.clientWidth || 340));
  const H = cfg.altezza || 170;
  const m = { s: 36, d: 10, a: 12, b: 22 };
  const pw = W - m.s - m.d, ph = H - m.a - m.b;
  const n = Math.max(1, diffGiorni(cfg.da, cfg.a));
  const barre = cfg.serie.some(s => s.tipo === 'barre');
  const passo = barre ? pw / (n + 1) : pw / n;
  const x = iso => m.s + (barre ? passo * (diffGiorni(cfg.da, iso) + 0.5) : passo * diffGiorni(cfg.da, iso));

  const tutti = [];
  for (const s of cfg.serie) for (const p of s.punti) if (p.y != null && p.x >= cfg.da && p.x <= cfg.a) tutti.push(p.y);
  for (const f of cfg.fascia || []) { if (f.lo != null) tutti.push(f.lo); if (f.hi != null) tutti.push(f.hi); }
  for (const s of cfg.soglie || []) tutti.push(s.y);
  if (!tutti.length) {
    el.innerHTML = `<div class="grafico-vuoto">Nessun dato nel periodo</div>`;
    return;
  }
  let lo = cfg.yMin ?? Math.min(...tutti), hi = cfg.yMax ?? Math.max(...tutti);
  if (cfg.zero || barre) lo = Math.min(0, lo);
  if (hi === lo) { hi += 1; lo -= cfg.zero || barre ? 0 : 1; }
  const pad = (hi - lo) * 0.08;
  if (cfg.yMax == null) hi += pad;
  if (cfg.yMin == null && !(cfg.zero || barre)) lo -= pad;
  const y = v => m.a + ph - ((v - lo) / (hi - lo)) * ph;
  const fmtY = cfg.fmtY || (v => fmtNum(v, Math.abs(hi - lo) < 10 ? 1 : 0));

  let g = '';
  // griglia orizzontale (4 linee)
  for (let i = 0; i <= 3; i++) {
    const v = lo + ((hi - lo) * i) / 3;
    const yy = y(v);
    g += `<line class="g-griglia" x1="${m.s}" x2="${W - m.d}" y1="${yy}" y2="${yy}"/>`;
    g += `<text class="g-etic" x="${m.s - 6}" y="${yy + 3.5}" text-anchor="end">${esc(fmtY(v))}</text>`;
  }
  // etichette asse X: inizio, metà, fine
  const etX = [cfg.da, addGiorni(cfg.da, Math.round(n / 2)), cfg.a];
  etX.forEach((d, i) => {
    const anc = i === 0 ? 'start' : i === 2 ? 'end' : 'middle';
    const xx = i === 0 ? m.s : i === 2 ? W - m.d : x(d);
    g += `<text class="g-etic" x="${xx}" y="${H - 6}" text-anchor="${anc}">${fmtGM(d)}</text>`;
  });
  // fascia
  const fascia = (cfg.fascia || []).filter(f => f.lo != null && f.hi != null && f.x >= cfg.da && f.x <= cfg.a);
  if (fascia.length > 1) {
    const su = fascia.map(f => `${x(f.x)},${y(f.hi)}`).join(' ');
    const giu = fascia.slice().reverse().map(f => `${x(f.x)},${y(f.lo)}`).join(' ');
    g += `<polygon class="g-fascia" points="${su} ${giu}"/>`;
  }
  // soglie
  for (const s of cfg.soglie || []) {
    g += `<line class="g-soglia" x1="${m.s}" x2="${W - m.d}" y1="${y(s.y)}" y2="${y(s.y)}"/>`;
    if (s.etichetta) g += `<text class="g-etic g-etic-soglia" x="${W - m.d}" y="${y(s.y) - 4}" text-anchor="end">${esc(s.etichetta)}</text>`;
  }
  // serie
  for (const s of cfg.serie) {
    const pts = s.punti.filter(p => p.y != null && p.x >= cfg.da && p.x <= cfg.a).sort((a, b) => a.x.localeCompare(b.x));
    const cls = s.classe || 'acc';
    if (s.tipo === 'barre') {
      const bw = Math.max(2, Math.min(18, passo * 0.68));
      for (const p of pts) {
        const y0 = y(Math.max(lo, 0)), y1 = y(p.y);
        g += `<rect class="g-barra g-${cls}" x="${x(p.x) - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(1, Math.abs(y0 - y1))}" rx="${Math.min(3, bw / 3)}"/>`;
      }
    } else if (s.tipo === 'punti') {
      for (const p of pts) g += `<circle class="g-punto g-${cls}" cx="${x(p.x)}" cy="${y(p.y)}" r="${s.r || 2.6}"/>`;
    } else {
      if (pts.length > 1) g += `<polyline class="g-linea g-${cls}" points="${pts.map(p => `${x(p.x)},${y(p.y)}`).join(' ')}"/>`;
      if (s.puntini || pts.length === 1) for (const p of pts) g += `<circle class="g-punto g-${cls}" cx="${x(p.x)}" cy="${y(p.y)}" r="3"/>`;
    }
  }
  g += `<line class="g-cursore" x1="0" x2="0" y1="${m.a}" y2="${m.a + ph}" visibility="hidden"/>`;

  el.innerHTML = `<div class="g-info" aria-live="polite"></div><svg class="g-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(cfg.titolo || 'Grafico')}">${g}</svg>`;

  // Tocco: mostra i valori del giorno più vicino
  const svgEl = el.querySelector('svg');
  const info = el.querySelector('.g-info');
  const cursore = el.querySelector('.g-cursore');
  const mostra = ev => {
    const r = svgEl.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const idx = Math.round((px - m.s - (barre ? passo / 2 : 0)) / passo);
    const d = addGiorni(cfg.da, Math.max(0, Math.min(n, idx)));
    const parti = [];
    for (const s of cfg.serie) {
      const p = s.punti.find(q => q.x === d && q.y != null);
      if (p) parti.push(`${s.nome ? esc(s.nome) + ' ' : ''}<b>${esc((s.fmt || fmtY)(p.y))}</b>`);
    }
    const f = fascia.find(q => q.x === d);
    if (f && cfg.nomeFascia) parti.push(`${esc(cfg.nomeFascia)} ${esc(fmtY(f.lo))}–${esc(fmtY(f.hi))}`);
    info.innerHTML = `<span class="g-data">${fmtGM(d)}</span> ${parti.length ? parti.join(' · ') : '—'}`;
    cursore.setAttribute('x1', x(d)); cursore.setAttribute('x2', x(d));
    cursore.setAttribute('visibility', 'visible');
  };
  svgEl.addEventListener('pointerdown', mostra);
  svgEl.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'mouse') mostra(e); });
}

/** Mini grafico (sparkline) in linea, per le circonferenze. */
export function sparkline(valori, W = 90, H = 26) {
  const v = valori.filter(x => x != null);
  if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v);
  const sx = i => 2 + (i / (v.length - 1)) * (W - 4);
  const sy = val => hi === lo ? H / 2 : 2 + (1 - (val - lo) / (hi - lo)) * (H - 4);
  const pts = v.map((val, i) => `${sx(i)},${sy(val)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${pts}"/><circle cx="${sx(v.length - 1)}" cy="${sy(v[v.length - 1])}" r="2.4"/></svg>`;
}

/** Ridisegna tutti i grafici presenti (es. dopo una rotazione dello schermo). */
export function ridisegnaTutti(radice = document) {
  for (const el of radice.querySelectorAll('.grafico')) if (el._cfg) disegna(el, el._cfg);
}
