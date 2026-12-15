// Salute e recupero: import da Apple Salute (via appunti), inserimento manuale, grafici.

import { S, giorno, aggiornaGiorno } from '../store.js';
import { oggiISO, addGiorni, fmtGM, fmtGMA, fmtLungo, fmtNum, parseNum, esc, ICONE, toast, apriFoglio, isoValida, intervallo, media, devStd } from '../util.js';
import { parseSalute } from '../parser-salute.js';
import { mediaMobile, valori } from '../calcoli.js';
import { disegna } from '../grafici.js';

export const titolo = 'Salute';
const stato = { periodo: 28 };

export const CAMPI = [
  { k: 'sonno', nome: 'Sonno', unita: 'h', dec: 1, min: 0, max: 20, mode: 'decimal' },
  { k: 'hrv', nome: 'HRV (SDNN)', unita: 'ms', dec: 0, min: 5, max: 250, mode: 'decimal' },
  { k: 'fcr', nome: 'FC a riposo', unita: 'bpm', dec: 0, min: 25, max: 130, mode: 'decimal' },
  { k: 'passi', nome: 'Passi', unita: '', dec: 0, min: 0, max: 100000, mode: 'numeric' },
  { k: 'walking', nome: 'Walking pad', unita: 'min', dec: 0, min: 0, max: 600, mode: 'numeric' },
  { k: 'spo2', nome: 'SpO2', unita: '%', dec: 0, min: 70, max: 100, mode: 'decimal' },
  { k: 'resp', nome: 'Freq. respiratoria', unita: '/min', dec: 1, min: 5, max: 40, mode: 'decimal' },
];
const fmtCampo = (k, v) => {
  const c = CAMPI.find(x => x.k === k);
  return v == null ? '—' : fmtNum(v, c.dec, { migliaia: k === 'passi' });
};

// ---------- Import dagli appunti ----------
/**
 * Pulsante "Incolla da Salute": legge gli appunti (iOS chiede un tocco su "Incolla"),
 * riconosce il testo del Comando Rapido e mostra l'anteprima.
 */
export async function incollaDaSalute(app) {
  let testo = '';
  try {
    if (!navigator.clipboard?.readText) throw new Error('non supportato');
    testo = await navigator.clipboard.readText();
  } catch {
    toast('Non riesco a leggere gli appunti: incolla il testo nella casella.');
    if (app.vista !== 'salute') await app.vai('salute');
    document.getElementById('testo-salute')?.focus();
    return;
  }
  anteprima(app, testo);
}

function anteprima(app, testo) {
  const r = parseSalute(testo);
  if (!r.riconosciuto || !Object.keys(r.valori).length) {
    apriFoglio(`
      <p class="sec">${esc(r.avvisi.join(' '))}</p>
      <div class="spazio"></div>
      <p class="nota">Testo letto:</p>
      <pre class="codice">${esc(testo.slice(0, 400) || '(vuoto)')}</pre>
      <div class="spazio"></div>
      <p class="nota">Esegui prima il Comando Rapido "LifeOS Salute": copia i dati negli appunti. La guida è in Impostazioni.</p>`, { titolo: 'Niente da importare' });
    return;
  }
  const esist = giorno(r.data)?.salute || {};
  const righe = CAMPI.filter(c => r.valori[c.k] != null).map(c => {
    const vecchio = esist[c.k];
    const cambia = vecchio != null && vecchio !== r.valori[c.k];
    return `<div class="lista-riga"><span>${esc(c.nome)}</span><span class="num">${cambia ? `<span class="ter" style="text-decoration:line-through">${fmtCampo(c.k, vecchio)}</span> → ` : ''}<b>${fmtCampo(c.k, r.valori[c.k])}</b> <span class="ter">${c.unita}</span></span></div>`;
  }).join('');
  const f = apriFoglio(`
    <label class="campo"><span>Giorno ${r.dataDalTesto ? '' : '(non indicato nel testo: uso oggi)'}</span><input type="date" id="imp-data" value="${r.data}" max="${oggiISO()}"></label>
    <div class="spazio-s"></div>
    ${righe}
    ${r.avvisi.length ? `<p class="nota" style="margin-top:8px">${esc(r.avvisi.join(' '))}</p>` : ''}
    <p class="nota" style="margin-top:8px">Il sonno è quello della notte che finisce in questo giorno (giorno del risveglio). I campi vuoti non cancellano i valori già salvati.</p>
    <div class="spazio"></div>
    <button class="btn btn-acc btn-largo" data-az="salva-import">Salva</button>
  `, {
    titolo: 'Dati da Salute',
    onClick: async (e, b, chiudi) => {
      if (b.dataset.az !== 'salva-import') return;
      const d = f.el.querySelector('#imp-data').value;
      if (!isoValida(d)) { toast('Data non valida'); return; }
      await aggiornaGiorno(d, { salute: r.valori });
      chiudi();
      toast(`Salute del ${fmtGM(d)} salvata ✓`);
      app.ridisegna();
    },
  });
}

// ---------- Card ----------
function cardImport() {
  return `<div class="card">
    <button class="btn btn-acc btn-largo" data-az="incolla" style="min-height:54px;font-size:17px">${ICONE.incolla} Incolla da Salute</button>
    <p class="nota" style="margin-top:8px">Prima esegui il Comando Rapido "LifeOS Salute", poi torna qui e tocca il pulsante. iOS ti chiede di confermare con "Incolla".</p>
    <details class="piega" style="margin-top:4px">
      <summary><span class="sec piccolo">Oppure incolla il testo a mano</span></summary>
      <textarea id="testo-salute" rows="6" placeholder="LIFEOS-SALUTE&#10;data: 2027-01-05&#10;sonno: 7,2&#10;…"></textarea>
      <div class="spazio-s"></div>
      <button class="btn btn-contorno btn-largo" data-az="leggi-testo">Leggi il testo</button>
    </details>
  </div>`;
}

function cardManuale() {
  const d = stato.dataManuale || oggiISO();
  const s = giorno(d)?.salute || {};
  return `<details class="card piega" id="card-manuale" ${stato.manualeAperto ? 'open' : ''}>
    <summary><span>Inserisci a mano</span></summary>
    <label class="campo"><span>Giorno</span><input type="date" id="man-data" value="${d}" max="${oggiISO()}"></label>
    <div class="spazio-s"></div>
    <div class="griglia-campi">
      ${CAMPI.map(c => `<label class="campo"><span>${esc(c.nome)}</span><div class="input-unita"><input type="text" inputmode="${c.mode}" data-man="${c.k}" value="${s[c.k] != null ? fmtNum(s[c.k], c.dec === 0 && c.k !== 'passi' ? 0 : c.dec) : ''}" placeholder="—"><i>${c.unita}</i></div></label>`).join('')}
    </div>
    <p class="nota" style="margin-top:8px">Sonno in ore (7,5 = 7 h 30'). Lascia vuoto ciò che non hai. Svuotare un campo cancella il valore.</p>
    <div class="spazio-s"></div>
    <button class="btn btn-acc btn-largo" data-az="salva-manuale">Salva</button>
  </details>`;
}

function cardGrafici() {
  return `
    <div class="seg" style="margin-bottom:12px">${[[14, '14 giorni'], [28, '28 giorni'], [90, '90 giorni']].map(([v, t]) => `<button data-az="periodo" data-v="${v}" class="${stato.periodo === v ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="colonne">
      <div class="card"><div class="card-titolo">Sonno <span class="ter" id="t-sonno"></span></div><div class="grafico" id="g-sonno"></div>
        <div class="legenda-g"><span><i></i>ore dormite</span><span><i class="soglia"></i>7 h</span></div></div>
      <div class="card"><div class="card-titolo">HRV <span class="ter" id="t-hrv"></span></div><div class="grafico" id="g-hrv"></div>
        <div class="legenda-g"><span><i class="grigio"></i>giorno</span><span><i></i>media 28 gg</span><span><i class="fascia"></i>media ± 1 DS</span></div>
        <p class="nota" style="margin-top:6px">L'HRV (SDNN dell'Apple Watch) va confrontata solo con la tua media, mai con valori "normali" generici.</p></div>
      <div class="card"><div class="card-titolo">FC a riposo <span class="ter" id="t-fcr"></span></div><div class="grafico" id="g-fcr"></div>
        <div class="legenda-g"><span><i class="grigio"></i>giorno</span><span><i></i>media 28 gg</span></div></div>
      <div class="card"><div class="card-titolo">Passi <span class="ter" id="t-passi"></span></div><div class="grafico" id="g-passi"></div></div>
      <div class="card"><div class="card-titolo">Walking pad <span class="ter" id="t-walking"></span></div><div class="grafico" id="g-walking"></div></div>
    </div>`;
}

function disegnaGrafici(el) {
  const a = oggiISO();
  const da = addGiorni(a, -stato.periodo + 1);
  const pts = k => valori('salute.' + k, da, a).map(p => ({ x: p.data, y: p.v }));
  const mediaTxt = (k, dec, unita) => {
    const m = media(valori('salute.' + k, da, a).map(p => p.v));
    return m != null ? `media ${fmtNum(m, dec, { migliaia: k === 'passi' })}${unita}` : '';
  };
  for (const [k, dec, u] of [['sonno', 1, ' h'], ['hrv', 0, ' ms'], ['fcr', 0, ' bpm'], ['passi', 0, ''], ['walking', 0, ' min']]) {
    el.querySelector('#t-' + k).textContent = mediaTxt(k, dec, u);
  }

  disegna(el.querySelector('#g-sonno'), {
    titolo: 'Sonno', da, a, zero: true,
    serie: [{ nome: 'sonno', punti: pts('sonno'), tipo: 'barre', classe: 'acc', fmt: v => fmtNum(v, 1) + ' h' }],
    soglie: [{ y: 7, etichetta: '7 h' }],
    fmtY: v => fmtNum(v, 0),
  });

  // HRV: media mobile 28 gg e fascia ±1 DS (calcolate su ogni giorno)
  const giorni = intervallo(da, a);
  const fascia = [], mm = [];
  for (const d of giorni) {
    const v = valori('salute.hrv', addGiorni(d, -27), d).map(p => p.v);
    if (v.length >= 7) {
      const m = media(v), s = devStd(v) || 0;
      mm.push({ x: d, y: m });
      fascia.push({ x: d, lo: m - s, hi: m + s });
    }
  }
  disegna(el.querySelector('#g-hrv'), {
    titolo: 'HRV', da, a, nomeFascia: 'normale',
    serie: [
      { nome: 'HRV', punti: pts('hrv'), tipo: 'punti', classe: 'grigio', r: 3, fmt: v => fmtNum(v, 0) + ' ms' },
      { nome: 'media', punti: mm, tipo: 'linea', classe: 'acc', fmt: v => fmtNum(v, 0) },
    ],
    fascia,
  });

  const mf = giorni.map(d => ({ x: d, y: mediaMobile('salute.fcr', d, 28) })).filter(p => p.y != null);
  disegna(el.querySelector('#g-fcr'), {
    titolo: 'FC a riposo', da, a,
    serie: [
      { nome: 'FC', punti: pts('fcr'), tipo: 'punti', classe: 'grigio', r: 3, fmt: v => fmtNum(v, 0) + ' bpm' },
      { nome: 'media', punti: mf, tipo: 'linea', classe: 'acc', fmt: v => fmtNum(v, 0) },
    ],
  });
  disegna(el.querySelector('#g-passi'), {
    titolo: 'Passi', da, a, zero: true, altezza: 140,
    serie: [{ nome: 'passi', punti: pts('passi'), tipo: 'barre', classe: 'grigio', fmt: v => fmtNum(v, 0, { migliaia: true }) }],
    fmtY: v => (v >= 1000 ? fmtNum(v / 1000, 0) + 'k' : fmtNum(v, 0)),
  });
  disegna(el.querySelector('#g-walking'), {
    titolo: 'Walking pad', da, a, zero: true, altezza: 140,
    serie: [{ nome: 'walking pad', punti: pts('walking'), tipo: 'barre', classe: 'grigio', fmt: v => fmtNum(v, 0) + ' min' }],
    soglie: [{ y: 60, etichetta: '60′' }],
  });
}

export async function mostra(el, app, params = {}) {
  el.innerHTML = `<div class="griglia-2"><div>${cardImport()}</div><div>${cardManuale()}</div></div>${cardGrafici()}
    <p class="nota centro" style="margin:8px 0 0">Come creare il Comando Rapido: <button class="btn-link" data-az="guida">Impostazioni › Comando Rapido</button></p>`;
  disegnaGrafici(el);

  el.onclick = async e => {
    const b = e.target.closest('[data-az]');
    if (!b) return;
    const az = b.dataset.az;
    if (az === 'incolla') incollaDaSalute(app);
    else if (az === 'leggi-testo') anteprima(app, el.querySelector('#testo-salute').value);
    else if (az === 'periodo') { stato.periodo = Number(b.dataset.v); app.ridisegna(); }
    else if (az === 'guida') app.vai('impostazioni', { sezione: 'comando' });
    else if (az === 'salva-manuale') {
      const d = el.querySelector('#man-data').value;
      if (!isoValida(d)) { toast('Data non valida'); return; }
      const patch = {};
      for (const c of CAMPI) {
        const inp = el.querySelector(`[data-man="${c.k}"]`);
        const v = parseNum(c.k === 'passi' ? inp.value.replace(/[.\s']/g, '') : inp.value);
        if (inp.value.trim() === '') patch[c.k] = null;
        else if (v == null || v < c.min || v > c.max) { toast(`${c.nome}: valore non valido`); return; }
        else patch[c.k] = c.k === 'passi' || c.k === 'walking' ? Math.round(v) : v;
      }
      await aggiornaGiorno(d, { salute: patch });
      stato.dataManuale = d;
      stato.manualeAperto = true;
      toast(`Salvato per ${fmtLungo(d)} ✓`);
      app.ridisegna();
    }
  };
  el.onchange = e => {
    if (e.target.id === 'man-data') {
      stato.dataManuale = e.target.value;
      stato.manualeAperto = true;
      app.ridisegna();
    }
  };
}
