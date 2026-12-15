// Report: testo compatto da copiare nella chat con Claude.

import { oggiISO, addGiorni, esc, ICONE, toast, isoValida, diffGiorni } from '../util.js';
import { generaReport, SEZIONI } from '../report.js';

export const titolo = 'Report';
const CHIAVE = 'lifeos-report';

function leggiPref() {
  try {
    const p = JSON.parse(localStorage.getItem(CHIAVE) || '{}');
    return { periodo: p.periodo || 7, da: p.da || null, a: p.a || null, sezioni: p.sezioni || SEZIONI.map(s => s.id) };
  } catch { return { periodo: 7, da: null, a: null, sezioni: SEZIONI.map(s => s.id) }; }
}
function salvaPref(p) { localStorage.setItem(CHIAVE, JSON.stringify(p)); }

let testo = '';

function intervalloDa(p) {
  const oggi = oggiISO();
  if (p.periodo === 'pers' && isoValida(p.da) && isoValida(p.a) && p.da <= p.a) return { da: p.da, a: p.a };
  const n = p.periodo === 'pers' ? 7 : p.periodo;
  return { da: addGiorni(oggi, -(n - 1)), a: oggi };
}

export async function mostra(el, app) {
  const p = leggiPref();
  const { da, a } = intervalloDa(p);
  const condividi = !!navigator.share;
  el.innerHTML = `
    <div class="card">
      <div class="card-titolo">Periodo</div>
      <div class="seg">${[[7, '7 giorni'], [14, '14'], [28, '28'], ['pers', 'Date']].map(([v, t]) => `<button data-az="periodo" data-v="${v}" class="${p.periodo === v ? 'on' : ''}">${t}</button>`).join('')}</div>
      ${p.periodo === 'pers' ? `<div class="spazio-s"></div><div class="griglia-campi">
        <label class="campo"><span>Dal</span><input type="date" id="r-da" value="${da}" max="${oggiISO()}"></label>
        <label class="campo"><span>Al</span><input type="date" id="r-a" value="${a}" max="${oggiISO()}"></label></div>` : ''}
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
      <p class="nota" style="margin-top:8px">Incollalo nella chat con Claude e chiedi di analizzarlo e di dirti come aggiustare scheda e carichi.</p>
    </div>`;

  const genera = () => {
    const q = leggiPref();
    const r = intervalloDa(q);
    if (diffGiorni(r.da, r.a) > 120) { toast('Periodo troppo lungo (max 4 mesi)'); return; }
    testo = generaReport({ da: r.da, a: r.a, sezioni: q.sezioni });
    el.querySelector('#r-testo').textContent = testo;
    el.querySelector('#r-out').hidden = false;
  };

  el.onclick = async e => {
    const b = e.target.closest('[data-az]');
    if (!b) return;
    const az = b.dataset.az;
    const q = leggiPref();
    if (az === 'periodo') {
      q.periodo = b.dataset.v === 'pers' ? 'pers' : Number(b.dataset.v);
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
