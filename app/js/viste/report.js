// Report: testo compatto da copiare nella chat con Claude.

import { oggiISO, addGiorni, esc, ICONE, toast, isoValida, diffGiorni, lunediDi, fmtGiornoBreve } from '../util.js';
import { generaReport, SEZIONI } from '../report.js';

export const titolo = 'Report';
const CHIAVE = 'lifeos-report';
const PERIODI = [['sett', 'Settimana'], ['sett-1', 'Scorsa'], ['28', '28 giorni'], ['pers', 'Date']];
const TUTTE = SEZIONI.map(s => s.id);

function leggiPref() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(CHIAVE) || '{}'); } catch { p = {}; }
  const periodo = PERIODI.some(([v]) => v === String(p.periodo)) ? String(p.periodo) : 'sett';
  // le sezioni nuove (che non esistevano quando hai salvato) partono accese
  const viste = p.viste || ['allenamenti', 'corpo', 'salute', 'checkin', 'segnali', 'giornalieri'];
  const scelte = p.sezioni || TUTTE;
  const sezioni = TUTTE.filter(id => scelte.includes(id) || !viste.includes(id));
  return { periodo, da: p.da || null, a: p.a || null, sezioni };
}
function salvaPref(p) { localStorage.setItem(CHIAVE, JSON.stringify({ ...p, viste: TUTTE })); }

let testo = '';

function intervalloDa(p) {
  const oggi = oggiISO();
  if (p.periodo === 'pers' && isoValida(p.da) && isoValida(p.a) && p.da <= p.a) return { da: p.da, a: p.a };
  if (p.periodo === 'sett') return { da: lunediDi(oggi), a: addGiorni(lunediDi(oggi), 6) };
  if (p.periodo === 'sett-1') { const da = addGiorni(lunediDi(oggi), -7); return { da, a: addGiorni(da, 6) }; }
  const n = p.periodo === '28' ? 28 : 7;
  return { da: addGiorni(oggi, -(n - 1)), a: oggi };
}

export async function mostra(el, app, params = {}) {
  if (params.periodo) { const q = leggiPref(); q.periodo = params.periodo; salvaPref(q); }
  const p = leggiPref();
  const { da, a } = intervalloDa(p);
  const condividi = !!navigator.share;
  el.innerHTML = `
    <div class="card">
      <div class="card-titolo">Periodo <span class="ter">${esc(fmtGiornoBreve(da))} – ${esc(fmtGiornoBreve(a))}</span></div>
      <div class="seg">${PERIODI.map(([v, t]) => `<button data-az="periodo" data-v="${v}" class="${p.periodo === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      ${p.periodo === 'pers' ? `<div class="spazio-s"></div><div class="griglia-campi">
        <label class="campo"><span>Dal</span><input type="date" id="r-da" value="${da}" max="${oggiISO()}"></label>
        <label class="campo"><span>Al</span><input type="date" id="r-a" value="${a}" max="${oggiISO()}"></label></div>` : ''}
      ${p.periodo === 'sett' ? '<p class="nota" style="margin-top:8px">Da lunedì a domenica. La domenica sera hai la settimana completa.</p>' : ''}
      <div class="spazio"></div>
      <div class="card-titolo">Sezioni</div>
      <div class="chips">${SEZIONI.map(s => `<button class="chip ${p.sezioni.includes(s.id) ? 'on' : ''}" data-az="sezione" data-v="${s.id}" aria-pressed="${p.sezioni.includes(s.id)}">${p.sezioni.includes(s.id) ? ICONE.ok : ''}${esc(s.nome)}</button>`).join('')}</div>
      <div class="spazio"></div>
      <button class="btn btn-acc btn-largo" data-az="genera">Genera report</button>
    </div>
    <div id="r-out" ${testo ? '' : 'hidden'}>
      <div class="gruppo-btn" style="margin-bottom:10px">
        <button class="btn" data-az="copia" id="btn-copia">${ICONE.copia} Copia</button>
        ${condividi ? `<button class="btn" data-az="condividi">${ICONE.condividi} Condividi</button>` : ''}
      </div>
      <pre class="report-testo" id="r-testo">${esc(testo)}</pre>
      <p class="nota" style="margin-top:8px">Copialo e incollalo dove vuoi: nella chat con Claude per un'analisi di allenamento e dieta, nelle note o in un messaggio.</p>
    </div>`;

  const genera = () => {
    const q = leggiPref();
    const r = intervalloDa(q);
    if (diffGiorni(r.da, r.a) > 120) { toast('Periodo troppo lungo (max 4 mesi)'); return; }
    testo = generaReport({ da: r.da, a: r.a, sezioni: q.sezioni });
    el.querySelector('#r-testo').textContent = testo;
    el.querySelector('#r-out').hidden = false;
  };
  if (params.genera) {
    genera();
    setTimeout(() => el.querySelector('#r-out')?.scrollIntoView({ block: 'start' }), 60);
  }

  el.onclick = async e => {
    const b = e.target.closest('[data-az]');
    if (!b) return;
    const az = b.dataset.az;
    const q = leggiPref();
    if (az === 'periodo') {
      q.periodo = b.dataset.v;
      if (q.periodo === 'pers' && !q.da) { q.da = addGiorni(oggiISO(), -6); q.a = oggiISO(); }
      salvaPref(q); testo = ''; app.ridisegna();
    } else if (az === 'sezione') {
      const v = b.dataset.v;
      q.sezioni = q.sezioni.includes(v) ? q.sezioni.filter(x => x !== v) : SEZIONI.map(s => s.id).filter(x => x === v || q.sezioni.includes(x));
      salvaPref(q); app.ridisegna();
    } else if (az === 'genera') {
      genera();
      el.querySelector('#r-out').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (az === 'copia') {
      try {
        await navigator.clipboard.writeText(testo);
      } catch {
        // riserva: seleziona il testo e usa il comando di copia
        const r = document.createRange();
        r.selectNodeContents(el.querySelector('#r-testo'));
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
        document.execCommand('copy');
      }
      b.innerHTML = `${ICONE.ok} Copiato`;
      toast('Report copiato ✓');
      setTimeout(() => { b.innerHTML = `${ICONE.copia} Copia`; }, 2000);
    } else if (az === 'condividi') {
      try { await navigator.share({ title: 'LifeOS report', text: testo }); } catch { /* annullato */ }
    }
  };
  el.onchange = e => {
    if (e.target.id === 'r-da' || e.target.id === 'r-a') {
      const q = leggiPref();
      q.da = el.querySelector('#r-da').value;
      q.a = el.querySelector('#r-a').value;
      salvaPref(q);
    }
  };
}
