// Corpo: peso (con media mobile a 7 giorni) e circonferenze.

import { S, giorno, aggiornaGiorno, salvaCirconferenze, eliminaCirconferenze } from '../store.js';
import { oggiISO, addGiorni, fmtGM, fmtGMA, fmtNum, parseNum, esc, ICONE, toast, apriFoglio, isoValida, diffGiorni, intervallo } from '../util.js';
import { mediaMobile, valori } from '../calcoli.js';
import { disegna, sparkline } from '../grafici.js';

export const titolo = 'Corpo';
const stato = { periodo: 90 };

export const MISURE = [
  { k: 'vita', nome: 'Vita (ombelico)' },
  { k: 'fianchi', nome: 'Fianchi' },
  { k: 'petto', nome: 'Petto' },
  { k: 'braccio', nome: 'Braccio contratto dx' },
  { k: 'coscia', nome: 'Coscia dx' },
  { k: 'collo', nome: 'Collo' },
];

function pesi() {
  return [...S.giorni.values()].filter(g => g.peso != null).map(g => ({ data: g.data, v: g.peso })).sort((a, b) => a.data.localeCompare(b.data));
}

function cardPeso() {
  const oggi = oggiISO();
  const tutti = pesi();
  const m7 = mediaMobile('peso', oggi, 7);
  const p7 = mediaMobile('peso', addGiorni(oggi, -7), 7);
  const varSett = m7 != null && p7 != null ? m7 - p7 : null;
  const ult = tutti[tutti.length - 1];
  const g = giorno(oggi);
  return `<div class="card">
    <div class="card-titolo">Peso</div>
    <div class="riga" style="align-items:flex-end;gap:16px;flex-wrap:wrap">
      <div><div class="ter piccolo">Media 7 giorni</div><div class="enorme">${m7 != null ? fmtNum(m7, 1) : '—'}<span class="sec" style="font-size:16px;font-weight:600"> kg</span></div></div>
      <div><div class="ter piccolo">Variazione</div><div class="grande ${varSett != null && varSett < 0 ? 'acc' : ''}">${varSett != null ? fmtNum(varSett, 1, { segno: true }) + ' kg/sett.' : '—'}</div>
        <div class="ter piccolo">${varSett != null ? fmtNum((varSett / p7) * 100, 1, { segno: true }) + '% a settimana' : 'servono 2 settimane di dati'}</div></div>
    </div>
    <div class="spazio"></div>
    <div class="griglia-campi">
      <label class="campo"><span>Data</span><input type="date" id="peso-data" value="${oggi}" max="${oggi}"></label>
      <label class="campo"><span>Peso</span><div class="input-unita"><input type="text" inputmode="decimal" id="peso-val" value="${g?.peso != null ? fmtNum(g.peso, 1) : ''}" placeholder="${ult ? fmtNum(ult.v, 1) : '—'}"><i>kg</i></div></label>
    </div>
    <div class="spazio-s"></div>
    <button class="btn btn-acc btn-largo" data-az="salva-peso">Salva peso</button>
    <p class="nota" style="margin-top:8px">Mattina, a digiuno, dopo il bagno. Il singolo dato è rumore: conta la linea della media.</p>
  </div>`;
}

function cardGraficoPeso() {
  return `<div class="card">
    <div class="riga-sp" style="margin-bottom:8px">
      <div class="card-titolo" style="margin:0">Andamento</div>
      <div class="seg" style="width:190px">${[[30, '30 gg'], [90, '90 gg'], [0, 'Tutto']].map(([v, t]) => `<button data-az="periodo" data-v="${v}" class="${stato.periodo === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    </div>
    <div class="grafico" id="g-peso"></div>
    <div class="legenda-g"><span><i></i>media 7 giorni</span><span><i class="grigio"></i>pesate</span></div>
  </div>`;
}

function disegnaPeso(el) {
  const tutti = pesi();
  const g = el.querySelector('#g-peso');
  if (!tutti.length) { g.innerHTML = '<div class="grafico-vuoto">Ancora nessuna pesata</div>'; return; }
  const a = oggiISO();
  const da = stato.periodo ? addGiorni(a, -stato.periodo + 1) : tutti[0].data;
  const mm = intervallo(addGiorni(da, 0), a).map(d => ({ x: d, y: mediaMobile('peso', d, 7) })).filter(p => p.y != null);
  disegna(g, {
    titolo: 'Peso', da, a, altezza: 190,
    serie: [
      { nome: 'pesata', punti: tutti.map(p => ({ x: p.data, y: p.v })), tipo: 'punti', classe: 'tenue', fmt: v => fmtNum(v, 1) + ' kg' },
      { nome: 'media', punti: mm, tipo: 'linea', classe: 'acc', fmt: v => fmtNum(v, 1) + ' kg' },
    ],
    fmtY: v => fmtNum(v, 1),
  });
}

function cardUltimePesate() {
  const tutti = pesi().slice(-10).reverse();
  if (!tutti.length) return '';
  return `<details class="card piega"><summary><span>Ultime pesate</span></summary>
    ${tutti.map(p => `<div class="lista-riga"><span>${fmtGMA(p.data)}</span><span class="riga"><b class="num">${fmtNum(p.v, 1)} kg</b><button class="btn-icona" data-az="elimina-peso" data-d="${p.data}" aria-label="Elimina pesata del ${fmtGM(p.data)}">${ICONE.cestino}</button></span></div>`).join('')}
  </details>`;
}

function cardCirconferenze() {
  const c = S.circonferenze;
  const ult = c[c.length - 1], prec = c[c.length - 2], primo = c[0];
  const gg = ult ? diffGiorni(ult.data, oggiISO()) : null;
  const d = (a, b) => (a != null && b != null ? fmtNum(a - b, 1, { segno: true }) : '—');
  const righe = MISURE.map(m => `<tr>
      <td>${esc(m.nome)}</td>
      <td><b>${ult?.[m.k] != null ? fmtNum(ult[m.k], 1) : '—'}</b></td>
      <td>${d(ult?.[m.k], prec?.[m.k])}</td>
      <td>${c.length > 1 ? d(ult?.[m.k], primo?.[m.k]) : '—'}</td>
      <td>${sparkline(c.map(x => x[m.k]), 64, 22)}</td>
    </tr>`).join('');
  return `<div class="card">
    <div class="card-titolo">Circonferenze <span class="ter">${ult ? `ultima ${fmtGM(ult.data)}${gg >= 14 ? ' · da rifare' : ` · prossima tra ${14 - gg} gg`}` : 'ogni 2 settimane'}</span></div>
    ${c.length ? `<div class="scorri-x"><table class="tabella">
      <tr><th>cm</th><th>Ultima</th><th>Δ prec.</th><th>Δ inizio</th><th></th></tr>${righe}</table></div>
      <p class="nota" style="margin-top:6px">Δ prec. = rispetto alla misura del ${prec ? fmtGM(prec.data) : '—'} · Δ inizio = rispetto al ${primo ? fmtGM(primo.data) : '—'}</p>` : '<p class="sec piccolo">Misura ogni 2 settimane, sempre nelle stesse condizioni (mattina, a digiuno).</p>'}
    <div class="spazio"></div>
    <button class="btn btn-acc btn-largo" data-az="nuova-misura">Nuova misura</button>
    ${c.length ? `<details class="piega" style="margin-top:6px"><summary><span class="sec piccolo">Tutte le misure</span></summary>
      ${c.slice().reverse().map(x => `<button class="lista-riga" data-az="modifica-misura" data-d="${x.data}"><span>${fmtGMA(x.data)}</span><span class="ter piccolo">${MISURE.filter(m => x[m.k] != null).length}/6 misure ›</span></button>`).join('')}
    </details>` : ''}
  </div>`;
}

function foglioMisura(app, data = null) {
  const esistente = data ? S.circonferenze.find(c => c.data === data) : null;
  const rif = esistente || S.circonferenze[S.circonferenze.length - 1] || {};
  const f = apriFoglio(`
    <label class="campo"><span>Data</span><input type="date" id="mis-data" value="${esistente?.data || oggiISO()}" max="${oggiISO()}"></label>
    <div class="spazio"></div>
    <div class="griglia-campi">
      ${MISURE.map(m => `<label class="campo"><span>${esc(m.nome)}</span><div class="input-unita"><input type="text" inputmode="decimal" data-mis="${m.k}" value="${esistente?.[m.k] != null ? fmtNum(esistente[m.k], 1) : ''}" placeholder="${rif[m.k] != null ? fmtNum(rif[m.k], 1) : ''}"><i>cm</i></div></label>`).join('')}
    </div>
    <p class="nota" style="margin-top:8px">Il numero in grigio è la misura precedente.</p>
    <div class="spazio"></div>
    <button class="btn btn-acc btn-largo" data-az="salva-misura">Salva</button>
    ${esistente ? `<div class="spazio-s"></div><button class="btn btn-contorno btn-pericolo btn-largo" data-az="elimina-misura">${ICONE.cestino} Elimina questa misura</button>` : ''}
  `, {
    titolo: esistente ? 'Modifica misura' : 'Nuova misura',
    onClick: async (e, b, chiudi) => {
      if (b.dataset.az === 'salva-misura') {
        const d = f.el.querySelector('#mis-data').value;
        if (!isoValida(d)) { toast('Data non valida'); return; }
        const rec = { data: d };
        let n = 0;
        for (const inp of f.el.querySelectorAll('[data-mis]')) {
          const v = parseNum(inp.value);
          if (v != null) { if (v < 10 || v > 250) { toast(`Valore strano per ${inp.dataset.mis}`); return; } rec[inp.dataset.mis] = v; n++; }
        }
        if (!n) { toast('Inserisci almeno una misura'); return; }
        if (esistente && esistente.data !== d) await eliminaCirconferenze(esistente.data);
        await salvaCirconferenze(rec);
        chiudi(); toast('Misure salvate ✓'); app.ridisegna();
      }
      if (b.dataset.az === 'elimina-misura') {
        if (!confirm(`Eliminare le misure del ${fmtGMA(esistente.data)}?`)) return;
        await eliminaCirconferenze(esistente.data);
        chiudi(); toast('Misura eliminata'); app.ridisegna();
      }
    },
  });
}

export async function mostra(el, app) {
  el.innerHTML = `<div class="colonne">${cardPeso()}${cardGraficoPeso()}${cardCirconferenze()}${cardUltimePesate()}</div>`;
  disegnaPeso(el);

  el.onclick = async e => {
    const b = e.target.closest('[data-az]');
    if (!b) return;
    const az = b.dataset.az;
    if (az === 'salva-peso') {
      const d = el.querySelector('#peso-data').value;
      const v = parseNum(el.querySelector('#peso-val').value);
      if (!isoValida(d)) { toast('Data non valida'); return; }
      if (v == null || v < 30 || v > 250) { toast('Scrivi un peso valido (es. 89,6)'); return; }
      await aggiornaGiorno(d, { peso: Math.round(v * 10) / 10 });
      toast(`Peso del ${fmtGM(d)} salvato ✓`);
      app.ridisegna();
    } else if (az === 'periodo') {
      stato.periodo = Number(b.dataset.v);
      app.ridisegna();
    } else if (az === 'elimina-peso') {
      if (!confirm(`Eliminare la pesata del ${fmtGMA(b.dataset.d)}?`)) return;
      await aggiornaGiorno(b.dataset.d, { peso: null });
      app.ridisegna();
    } else if (az === 'nuova-misura') {
      foglioMisura(app);
    } else if (az === 'modifica-misura') {
      foglioMisura(app, b.dataset.d);
    }
  };
  el.onchange = e => {
    if (e.target.id === 'peso-data') {
      const g = giorno(e.target.value);
      el.querySelector('#peso-val').value = g?.peso != null ? fmtNum(g.peso, 1) : '';
    }
  };
}
