// Palestra: seduta (inserimento rapido), progressi, storico.

import { S, giorno, aggiornaGiorno, schedaAttiva, schedaPerId, impostazioni, salvaSeduta, eliminaSeduta, seduta as getSeduta } from '../store.js';
import {
  oggiISO, fmtLungo, fmtGM, fmtGiornoBreve, fmtNum, fmtKg, parseNum, esc, ICONE, toast, apriFoglio, uid, isoValida, addGiorni,
} from '../util.js';
import {
  settimanaDi, durata, infoSettimana, sedutaDef, variante, prescrizione, fmtPrescrizione, fmtRip, fmtRec,
  prossimaSeduta, trovaVariante, GRUPPI, MUSCOLI,
} from '../scheda.js';
import {
  suggerimento, proposta, serieOk, fmtSerie, incremento, conteggioSerie, puntiEsercizio, CON_KG,
} from '../progressione.js';
import { autoregolazione, MESSAGGI_AVVISO } from '../calcoli.js';
import { avviaTimer, fermaTimer, schermoAcceso, sbloccaAudio } from '../timer.js';
import { disegna } from '../grafici.js';

export const titolo = 'Palestra';

const stato = { sub: 'seduta', settimana: null, seduta: null, apertaId: null, progVar: null, mostraRegole: false };

export function esci() {
  schermoAcceso(false);
}

function ricordaRegole(e) {
  if (e.target.matches?.('[data-regole]')) stato.mostraRegole = e.target.open;
}

// ---------- Utilità sulla seduta ----------
function trovaSedutaSel(sch) {
  if (stato.apertaId) {
    const s = getSeduta(stato.apertaId);
    if (s) return s;
    stato.apertaId = null;
  }
  const pre = oggiISO() < sch.dataInizio;
  const cand = S.sedute.filter(s => s.schedaId === sch.id && s.settimana === stato.settimana && s.seduta === stato.seduta && !!s.preScheda === pre);
  return cand.find(s => s.stato === 'in-corso') || cand[cand.length - 1] || null;
}

function variantePrecedente(sch, idSeduta, cod) {
  for (let i = S.sedute.length - 1; i >= 0; i--) {
    const s = S.sedute[i];
    if (s.schedaId === sch.id && s.seduta === idSeduta && s.esercizi?.[cod]) return s.esercizi[cod].varId;
  }
  return null;
}

/** Aggiorna la prescrizione salvata nella voce (serie previste, range, RIR). */
function fissaPrescrizione(voce, slot, settimana, riduzione) {
  const v = variante(slot, voce.varId);
  const p = prescrizione(slot, settimana, riduzione, v);
  voce.previste = p.serie;
  voce.ripMin = slot.rip.min;
  voce.ripMax = slot.rip.max;
  voce.rir = p.rir;
  voce.rirMin = p.rirMin;
}

function creaSeduta(sch, n, id) {
  const def = sedutaDef(sch, id);
  const oggi = oggiISO();
  const sed = {
    id: uid(), schedaId: sch.id, settimana: n, seduta: id, data: oggi,
    stato: 'in-corso', inizio: Date.now(), fine: null, durata: null,
    riduzione: 'nessuna', preScheda: oggi < sch.dataInizio,
    riscaldamento: sch.riscaldamento.map(() => false),
    defaticamento: sch.defaticamento.map(() => false),
    note: '', esercizi: {},
  };
  for (const slot of def.esercizi) {
    const prec = variantePrecedente(sch, id, slot.cod);
    const varId = slot.varianti.some(v => v.id === prec) ? prec : slot.varianti[0].id;
    const voce = { varId, serie: [], rirReale: null, extra: 0 };
    fissaPrescrizione(voce, slot, n, sed.riduzione);
    sed.esercizi[slot.cod] = voce;
  }
  return sed;
}

function righeSerie(voce) {
  return Math.max((voce.previste || 0) + (voce.extra || 0), voce.serie.length, 1);
}

function suggPer(sch, slot, v, sed, n) {
  const imp = impostazioni();
  const p = prescrizione(slot, n);
  return suggerimento({ scheda: sch, slot, v, settimana: n, corrente: sed, inc: incremento(v, imp), rirOggi: p.rir });
}

// ---------- HTML ----------
function stepper({ i, campo, valore, passo, etichetta, classe = '' }) {
  return `<div class="stepper ${classe}">
    <button data-az="passo" data-i="${i}" data-campo="${campo}" data-d="${-passo}" aria-label="Meno ${etichetta}">${ICONE.meno}</button>
    <input type="text" inputmode="${campo === 'rip' ? 'numeric' : 'decimal'}" data-serie="${i}" data-campo="${campo}" value="${valore != null ? esc(campo === 'rip' ? valore : fmtKg(valore)) : ''}" placeholder="${campo === 'rip' ? 'rip' : etichetta}" aria-label="${etichetta} serie ${i + 1}" enterkeyhint="done">
    <button data-az="passo" data-i="${i}" data-campo="${campo}" data-d="${passo}" aria-label="Più ${etichetta}">${ICONE.piu}</button>
  </div>`;
}

function etichettaKg(v) {
  if (v.carico === 'corpo') return 'zavorra';
  if (v.carico === 'altezza') return 'cm';
  return 'kg';
}
function passoKg(v, imp) {
  if (v.carico === 'altezza') return 5;
  return incremento(v, imp) || 1;
}

function cardEsercizio(sch, def, slot, sed) {
  const imp = impostazioni();
  const voce = sed.esercizi[slot.cod];
  const v = variante(slot, voce.varId);
  const n = sed.settimana;
  const p = { serie: voce.previste, rir: voce.rir };
  const sugg = suggPer(sch, slot, v, sed, Math.max(1, n));
  const ult = sugg.ult;
  const haKg = v.carico !== 'nessuno';
  const righe = righeSerie(voce);
  const fatte = serieOk(voce).length;
  const passoRip = slot.rip.unita === 'm' ? 5 : 1;

  let serieHtml = '';
  for (let i = 0; i < righe; i++) {
    const s = voce.serie[i];
    const ok = !!(s && s.ok);
    const val = ok ? { kg: s.kg, rip: s.rip } : proposta(voce, i, sugg, slot, v);
    serieHtml += `<div class="serie-riga ${ok ? 'fatta' : ''}" data-riga="${i}">
      ${haKg ? stepper({ i, campo: 'kg', valore: val.kg, passo: passoKg(v, imp), etichetta: etichettaKg(v) }) : ''}
      ${stepper({ i, campo: 'rip', valore: val.rip, passo: passoRip, etichetta: slot.rip.unita === 'm' ? 'metri' : 'ripetizioni', classe: 'rip' })}
      <button class="btn-ok ${ok ? 'fatto' : ''}" data-az="conferma" data-i="${i}" aria-label="${ok ? 'Serie fatta: tocca per annullare' : 'Conferma serie ' + (i + 1)}">${ok ? ICONE.ok : i + 1}</button>
    </div>`;
  }

  const intest = `<div class="serie-int">${haKg ? `<span style="width:138px">${etichettaKg(v)}</span>` : ''}<span style="width:126px">${slot.rip.unita === 'm' ? 'metri' : 'rip'}${slot.rip.lato ? ' /lato' : ''}</span></div>`;

  const varianti = slot.varianti.length > 1 ? `<div class="varianti seg var-seg">${slot.varianti.map(x => `<button data-az="variante" data-var="${x.id}" class="${x.id === v.id ? 'on' : ''}">${esc(x.breve)}</button>`).join('')}</div>` : '';

  const rirBox = voce.rir != null ? `<div class="rir-reale"><span class="etic">RIR reale</span>${[0, 1, 2, 3, 4, 5].map(r => `<button data-az="rir" data-v="${r}" class="${voce.rirReale === r ? 'sel' : ''}">${r}</button>`).join('')}</div>` : '<span></span>';

  const iconaSugg = sugg.tipo === 'su' ? ICONE.su : ICONE.info;
  return `<div class="es" id="es-${slot.cod}" data-cod="${slot.cod}">
    <div class="es-testa">
      <span class="cod">${slot.cod}</span>
      <div class="flex1">
        <div class="es-nome">${esc(v.nome)}</div>
        <div class="es-presc">${p.serie} × ${fmtRip(slot.rip)}${p.rir != null ? ` · RIR ${p.rir}` : ''} · rec ${fmtRec(slot.rec)}</div>
      </div>
      <span class="pill ${fatte >= p.serie ? 'acc' : ''}">${fatte}/${p.serie}</span>
    </div>
    ${varianti}
    <div class="es-ultima">${ult ? `Ultima volta (${fmtGM(ult.seduta.data)}): <b>${esc(fmtSerie(v, serieOk(ult.voce), slot.rip))}</b>${ult.voce.rirReale != null ? ` · RIR ${ult.voce.rirReale}` : ''}` : '<span class="ter">Ultima volta: —</span>'}</div>
    <div class="sugg ${sugg.tipo}">${iconaSugg}<span>${esc(sugg.testo)}</span></div>
    <div class="serie-tab">${intest}${serieHtml}</div>
    <button class="btn btn-piccolo btn-largo btn-recupero" data-az="play-rec">${ICONE.play} Avvia recupero · ${fmtRec(recuperoDi(def, slot))}</button>
    <div class="es-piede">
      ${rirBox}
      <div class="es-azioni">
        ${(voce.extra || 0) > 0 && !(voce.serie[righe - 1]?.ok) ? `<button class="btn-link" data-az="meno-serie">− serie</button>` : ''}
        <button class="btn-link" data-az="piu-serie">+ serie</button>
      </div>
    </div>
    <details class="es-note"><summary>Note tecniche · ${esc(slot.gruppo)}${slot.superset ? ' · superset' : ''}</summary><div style="margin-top:4px">${esc(slot.note || '—')}</div></details>
  </div>`;
}

function blocchiEsercizi(sch, def, render) {
  // raggruppa per gruppo (pliometria, stabilità...) e tiene insieme i superset
  let html = '';
  let gruppo = null;
  const fatti = new Set();
  for (const slot of def.esercizi) {
    if (fatti.has(slot.cod)) continue;
    if (slot.gruppo !== gruppo) { gruppo = slot.gruppo; html += `<div class="gruppo-titolo">${esc(gruppo)}</div>`; }
    if (slot.superset) {
      const membri = def.esercizi.filter(e => e.superset === slot.superset);
      membri.forEach(m => fatti.add(m.cod));
      html += `<div class="superset"><div class="superset-etic">Superset · 45-60" tra i due</div>${membri.map(render).join('')}</div>`;
    } else {
      fatti.add(slot.cod);
      html += render(slot);
    }
  }
  return html;
}

function checklist(titoloCard, voci, stati, chiave, nota = '') {
  const fatti = stati.filter(Boolean).length;
  const tutti = fatti === voci.length;
  return `<details class="card piega" ${tutti ? '' : 'open'}>
    <summary><span>${esc(titoloCard)} <span class="${tutti ? 'ok' : 'ter'} piccolo">${fatti}/${voci.length}</span></span></summary>
    ${nota ? `<p class="nota" style="margin-bottom:4px">${esc(nota)}</p>` : ''}
    ${voci.map((t, i) => `<button class="check ${stati[i] ? 'on' : ''}" data-az="check" data-lista="${chiave}" data-i="${i}"><span class="box">${ICONE.ok}</span><span class="testo">${esc(t)}</span></button>`).join('')}
  </details>`;
}

function sedutaHtml(sch, sed) {
  const def = sedutaDef(sch, sed.seduta);
  const g = giorno(sed.data) || {};
  const info = infoSettimana(sch, sed.settimana);
  const c = conteggioSerie(sed);
  const min = sed.stato === 'in-corso' ? Math.round((Date.now() - sed.inizio) / 60000) : sed.durata;
  const ar = autoregolazione(oggiISO());
  return `
    <div class="card">
      <div class="riga-sp">
        <div>
          <div class="grande">Seduta ${sed.seduta} · Sett. ${sed.settimana}${sed.preScheda ? ' <span class="pill">pre-scheda</span>' : ''}</div>
          <div class="sec piccolo">${esc(info?.fase || '')} · ${esc(fmtLungo(sed.data))}</div>
        </div>
        <span class="pill ${sed.stato === 'in-corso' ? 'acc' : ''}">${sed.stato === 'in-corso' ? `In corso · ${min}'` : 'Completata'}</span>
      </div>
      <div class="sed-dati">
        <span class="pill">peso ${g.peso != null ? fmtNum(g.peso, 1) : '—'}</span>
        <span class="pill">sonno ${g.salute?.sonno != null ? fmtNum(g.salute.sonno, 1) + ' h' : '—'}</span>
        <span class="pill">energia ${g.checkin?.energia ?? '—'}</span>
        <span class="pill">serie ${c.fatte}/${c.previste}</span>
      </div>
      ${ar.avviso ? `<div class="sugg su" style="margin-top:10px">${ICONE.allerta}<span>${esc(MESSAGGI_AVVISO[ar.avviso])}</span></div>` : ''}
      <div class="spazio"></div>
      <div class="seg" role="group" aria-label="Serie della seduta">
        ${[['nessuna', 'Serie piene'], ['tutto', '−1/3 serie'], ['gambe', '−1/3 gambe']].map(([k, t]) => `<button data-az="riduzione" data-v="${k}" class="${(sed.riduzione || 'nessuna') === k ? 'on' : ''}">${t}</button>`).join('')}
      </div>
    </div>
    ${checklist('Riscaldamento · 12\'', sch.riscaldamento, sed.riscaldamento || [], 'riscaldamento')}
    <div class="esercizi-colonne">
      ${blocchiEsercizi(sch, def, slot => cardEsercizio(sch, def, slot, sed))}
    </div>
    ${checklist('Defaticamento', sch.defaticamento, sed.defaticamento || [], 'defaticamento', sch.defaticamentoNota || '')}
    <button class="btn ${sed.stato === 'in-corso' ? 'btn-acc' : 'btn-contorno'} btn-largo" data-az="fine">${sed.stato === 'in-corso' ? 'Termina seduta' : 'Dettagli, note e data'}</button>`;
}

function anteprimaHtml(sch, n, idSed) {
  const def = sedutaDef(sch, idSed);
  const pre = oggiISO() < sch.dataInizio;
  const fittizia = { id: '__anteprima__', data: oggiISO(), inizio: Date.now() };
  const righe = def.esercizi.map(slot => {
    const v = variante(slot, variantePrecedente(sch, idSed, slot.cod));
    const p = prescrizione(slot, n);
    const sugg = suggerimento({ scheda: sch, slot, v, settimana: n, corrente: fittizia, inc: incremento(v, impostazioni()), rirOggi: p.rir });
    return `<div class="anteprima-es">
      <span class="cod">${slot.cod}</span>
      <div class="flex1">
        <div style="font-weight:680">${esc(v.nome)}</div>
        <div class="es-presc">${esc(fmtPrescrizione(slot, p))}</div>
        ${sugg.ult ? `<div class="ter piccolo">Ultima: ${esc(fmtSerie(v, serieOk(sugg.ult.voce), slot.rip))}</div>` : ''}
        ${sugg.tipo === 'su' ? `<div class="acc piccolo" style="font-weight:650">${esc(sugg.testo)}</div>` : ''}
      </div>
    </div>`;
  }).join('');
  return `
    <button class="btn btn-acc btn-largo" data-az="inizia">Inizia seduta ${idSed}${pre ? ' (pre-scheda)' : ''}</button>
    <div class="spazio"></div>
    <div class="card"><div class="card-titolo">Seduta ${idSed} · ${esc(def.focus || '')}</div>${righe}</div>`;
}

function intestazioneSelezione(sch) {
  const n = stato.settimana;
  const info = infoSettimana(sch, n);
  const oggiN = settimanaDi(sch, oggiISO());
  return `
    <div class="chips-scorri" role="group" aria-label="Settimana">
      ${sch.settimane.map(s => `<button class="chip ${s.n === n ? 'on' : ''} ${s.n === oggiN ? 'oggi' : ''}" data-az="sett" data-n="${s.n}">Sett. ${s.n}</button>`).join('')}
    </div>
    <div class="spazio"></div>
    <div class="seg" role="group" aria-label="Seduta">
      ${sch.sedute.map(s => `<button data-az="sed" data-s="${s.id}" class="${s.id === stato.seduta ? 'on' : ''}">${esc(s.nome)} · ${esc(s.giorno || '')}</button>`).join('')}
    </div>
    <div class="spazio"></div>
    <div class="card">
      <div class="riga-sp"><div class="grande">${esc(info?.fase || '')}</div><span class="pill">Sett. ${n} di ${durata(sch)}</span></div>
      <p class="sec piccolo" style="margin-top:4px">${esc(info?.indicazioni || '')}</p>
      <details class="piega" ${stato.mostraRegole ? 'open' : ''} data-regole>
        <summary><span class="sec piccolo">Regole della scheda</span></summary>
        <ul class="sec piccolo" style="padding-left:18px;margin:4px 0 0">${(sch.promemoria || []).map(r => `<li style="margin-bottom:4px">${esc(r)}</li>`).join('')}</ul>
      </details>
    </div>`;
}

// ---------- Progressi ----------
function progressiHtml(sch) {
  const opzioni = [];
  for (const sed of sch.sedute) {
    opzioni.push(`<optgroup label="${esc(sed.nome)}">`);
    for (const slot of sed.esercizi) for (const v of slot.varianti) {
      opzioni.push(`<option value="${v.id}" ${v.id === stato.progVar ? 'selected' : ''}>${slot.cod} · ${esc(v.nome)}</option>`);
    }
    opzioni.push('</optgroup>');
  }
  const t = trovaVariante(sch, stato.progVar);
  const punti = puntiEsercizio(stato.progVar);
  let grafici = '';
  let spiegazione = '';
  if (t) {
    const forza = t.slot.gruppo === 'Forza' && ['bilanciere', 'manubri', 'kettlebell'].includes(t.v.carico);
    if (forza) spiegazione = '1RM stimato (Epley) della serie migliore di ogni seduta.';
    else if (t.v.carico === 'corpo' || t.v.carico === 'nessuno') spiegazione = 'Ripetizioni totali per seduta' + (t.v.carico === 'corpo' ? ' e zavorra massima.' : '.');
    else spiegazione = 'Carico massimo e ripetizioni totali per seduta.';
    grafici = `<div class="grafico" id="g-prog1"></div>${(!forza) ? '<div class="spazio"></div><div class="grafico" id="g-prog2"></div>' : ''}`;
  }
  const tab = punti.slice(-8).reverse().map(p => `<tr><td>${fmtGM(p.data)}</td><td>${p.settimana ?? '—'}</td><td style="text-align:left">${esc(fmtSerie(t?.v || { carico: 'bilanciere' }, p.serie, t?.slot.rip))}</td><td>${p.e1rm ? fmtNum(p.e1rm, 0) : '—'}</td></tr>`).join('');

  return `
    <div class="card">
      <label class="campo"><span>Esercizio</span><select id="prog-var">${opzioni.join('')}</select></label>
      <div class="spazio"></div>
      <p class="nota">${esc(spiegazione)}</p>
      <div class="spazio-s"></div>
      ${punti.length ? grafici : '<div class="grafico-vuoto">Ancora nessuna seduta con questo esercizio</div>'}
    </div>
    ${punti.length ? `<div class="card"><div class="card-titolo">Ultime sedute</div><div class="scorri-x"><table class="tabella"><tr><th>Data</th><th>Sett.</th><th style="text-align:left">Serie</th><th>1RM</th></tr>${tab}</table></div></div>` : ''}
    ${volumeHtml(sch)}`;
}

function disegnaProgressi(el, sch) {
  const t = trovaVariante(sch, stato.progVar);
  const punti = puntiEsercizio(stato.progVar);
  if (!t || !punti.length) return;
  const da = punti[0].data, a = punti[punti.length - 1].data === da ? addGiorni(da, 7) : punti[punti.length - 1].data;
  const forza = t.slot.gruppo === 'Forza' && ['bilanciere', 'manubri', 'kettlebell'].includes(t.v.carico);
  const g1 = el.querySelector('#g-prog1'), g2 = el.querySelector('#g-prog2');
  if (forza) {
    disegna(g1, { titolo: '1RM stimato', da, a, serie: [{ nome: '1RM', punti: punti.map(p => ({ x: p.data, y: p.e1rm })), tipo: 'linea', classe: 'acc', puntini: true, fmt: v => fmtNum(v, 1) + ' kg' }] });
    return;
  }
  if (t.v.carico === 'corpo' || t.v.carico === 'nessuno') {
    disegna(g1, { titolo: 'Ripetizioni totali', da, a, serie: [{ nome: 'rip. totali', punti: punti.map(p => ({ x: p.data, y: p.ripTot })), tipo: 'barre', classe: 'acc', fmt: v => fmtNum(v, 0) }] });
    if (t.v.carico === 'corpo') disegna(g2, { titolo: 'Zavorra', da, a, zero: true, altezza: 130, serie: [{ nome: 'zavorra', punti: punti.map(p => ({ x: p.data, y: p.kgMax })), tipo: 'linea', classe: 'grigio', puntini: true, fmt: v => fmtKg(v) + ' kg' }] });
    else g2?.remove();
    return;
  }
  const unita = t.v.carico === 'altezza' ? ' cm' : ' kg';
  disegna(g1, { titolo: 'Carico massimo', da, a, serie: [{ nome: 'carico max', punti: punti.map(p => ({ x: p.data, y: p.kgMax })), tipo: 'linea', classe: 'acc', puntini: true, fmt: v => fmtKg(v) + unita }] });
  disegna(g2, { titolo: 'Ripetizioni totali', da, a, altezza: 130, serie: [{ nome: 'rip. totali', punti: punti.map(p => ({ x: p.data, y: p.ripTot })), tipo: 'barre', classe: 'grigio', fmt: v => fmtNum(v, 0) }] });
}

function volumeHtml(sch) {
  // serie fatte per settimana della scheda e per gruppo muscolare principale
  const settimane = sch.settimane.map(s => s.n);
  const tab = {};
  const tot = {}, prev = {};
  for (const sed of S.sedute.filter(s => s.schedaId === sch.id && !s.preScheda)) {
    for (const voce of Object.values(sed.esercizi || {})) {
      const t = trovaVariante(sch, voce.varId);
      const m = t?.v.muscolo || 'Altro';
      const k = serieOk(voce).length;
      tab[m] ||= {};
      tab[m][sed.settimana] = (tab[m][sed.settimana] || 0) + k;
      tot[sed.settimana] = (tot[sed.settimana] || 0) + k;
      prev[sed.settimana] = (prev[sed.settimana] || 0) + (voce.previste || 0);
    }
  }
  const muscoli = MUSCOLI.filter(m => tab[m]);
  if (!muscoli.length) return '';
  const cella = v => (v ? v : '<span class="vuoto">·</span>');
  return `<div class="card"><div class="card-titolo">Volume settimanale · serie fatte</div>
    <div class="scorri-x"><table class="tab-volume">
      <tr><th>Gruppo</th>${settimane.map(n => `<th>S${n}</th>`).join('')}</tr>
      ${muscoli.map(m => `<tr><td>${esc(m === 'Potenza' ? 'Pliometria' : m)}</td>${settimane.map(n => `<td>${cella(tab[m][n])}</td>`).join('')}</tr>`).join('')}
      <tr class="tot"><td>Totale</td>${settimane.map(n => `<td>${tot[n] ? `${tot[n]}<span class="ter">/${prev[n]}</span>` : '<span class="vuoto">·</span>'}</td>`).join('')}</tr>
    </table></div>
    <p class="nota" style="margin-top:6px">Totale = serie fatte / previste nelle sedute registrate.</p>
  </div>`;
}

// ---------- Storico ----------
function storicoHtml() {
  const lista = S.sedute.slice().reverse();
  if (!lista.length) return '<div class="card"><div class="grafico-vuoto">Nessuna seduta registrata</div></div>';
  return `<div class="card">${lista.map(s => {
    const c = conteggioSerie(s);
    return `<button class="lista-riga" data-az="apri" data-id="${s.id}">
      <div><div style="font-weight:650">${esc(fmtGiornoBreve(s.data))} · Seduta ${s.seduta} · Sett. ${s.settimana}${s.preScheda ? ' · pre-scheda' : ''}</div>
      <div class="ter piccolo">${s.stato === 'in-corso' ? 'in corso' : `${s.durata ?? '—'} min`} · ${c.fatte}/${c.previste} serie${s.note ? ' · 📝' : ''}</div></div>
      ${ICONE.dx.replace('<svg', '<svg width="18" height="18" style="color:var(--txt3)"')}
    </button>`;
  }).join('')}</div>`;
}

// ---------- Vista ----------
export async function mostra(el, app, params = {}) {
  const sch = schedaAttiva();
  if (!sch) { el.innerHTML = '<div class="card">Nessuna scheda caricata. Importala da Impostazioni.</div>'; return; }

  if (params.settimana) { stato.settimana = params.settimana; stato.seduta = params.seduta; stato.apertaId = null; stato.sub = 'seduta'; }
  if (params.apriId) { stato.apertaId = params.apriId; stato.sub = 'seduta'; }
  if (stato.settimana == null) {
    const inCorso = S.sedute.find(s => s.stato === 'in-corso' && s.schedaId === sch.id);
    if (inCorso) { stato.settimana = inCorso.settimana; stato.seduta = inCorso.seduta; }
    else {
      const p = prossimaSeduta(sch, impostazioni(), oggiISO());
      stato.settimana = p ? Math.max(1, p.settimana) : durata(sch);
      stato.seduta = p ? p.idSeduta : sch.sedute[0].id;
    }
  }
  stato.settimana = Math.min(Math.max(1, stato.settimana), durata(sch));
  if (!sch.sedute.some(s => s.id === stato.seduta)) stato.seduta = sch.sedute[0].id;
  if (!stato.progVar || !trovaVariante(sch, stato.progVar)) {
    const forza = sch.sedute.flatMap(s => s.esercizi).find(e => e.gruppo === 'Forza');
    stato.progVar = (forza || sch.sedute[0].esercizi[0]).varianti[0].id;
  }

  let sed = stato.sub === 'seduta' ? trovaSedutaSel(sch) : null;
  if (params.avvia && !sed) {
    sed = creaSeduta(sch, stato.settimana, stato.seduta);
    await salvaSeduta(sed);
  }
  if (sed) { stato.settimana = sed.settimana; stato.seduta = sed.seduta; }

  const sub = `<div class="seg" role="tablist">
    ${[['seduta', 'Seduta'], ['progressi', 'Progressi'], ['storico', 'Storico']].map(([k, t]) => `<button data-az="sub" data-v="${k}" class="${stato.sub === k ? 'on' : ''}">${t}</button>`).join('')}
  </div><div class="spazio"></div>`;

  let corpo = '';
  if (stato.sub === 'seduta') {
    corpo = intestazioneSelezione(sch) + (sed ? sedutaHtml(schedaPerId(sed.schedaId) || sch, sed) : anteprimaHtml(sch, stato.settimana, stato.seduta));
  } else if (stato.sub === 'progressi') corpo = progressiHtml(sch);
  else corpo = storicoHtml();
  el.innerHTML = sub + corpo;

  if (stato.sub === 'progressi') disegnaProgressi(el, sch);
  schermoAcceso(!!(sed && sed.stato === 'in-corso' && stato.sub === 'seduta'));

  // ----- eventi -----
  const schSed = sed ? (schedaPerId(sed.schedaId) || sch) : sch;
  const def = sed ? sedutaDef(schSed, sed.seduta) : null;

  const ridisegnaCard = cod => {
    const slot = def.esercizi.find(e => e.cod === cod);
    const vecchia = el.querySelector(`#es-${CSS.escape(cod)}`);
    if (!slot || !vecchia) return app.ridisegna();
    vecchia.outerHTML = cardEsercizio(schSed, def, slot, sed);
    // aggiorna anche il contatore delle serie nella testata
    const c = conteggioSerie(sed);
    const pills = el.querySelectorAll('.sed-dati .pill');
    if (pills[3]) pills[3].textContent = `serie ${c.fatte}/${c.previste}`;
  };

  const valoreInput = (card, i, campo) => {
    const inp = card.querySelector(`input[data-serie="${i}"][data-campo="${campo}"]`);
    return inp ? parseNum(inp.value) : null;
  };

  const assicura = (voce, i) => {
    while (voce.serie.length <= i) voce.serie.push(null);
    if (!voce.serie[i]) voce.serie[i] = { kg: null, rip: null, ok: false };
    return voce.serie[i];
  };

  el.onchange = async e => {
    const t = e.target;
    if (t.id === 'prog-var') { stato.progVar = t.value; app.ridisegna(); return; }
    if (!sed || t.dataset.serie == null) return;
    const card = t.closest('.es');
    const voce = sed.esercizi[card.dataset.cod];
    const i = Number(t.dataset.serie);
    const s = assicura(voce, i);
    const v = parseNum(t.value);
    s[t.dataset.campo] = v == null ? null : (t.dataset.campo === 'rip' ? Math.max(0, Math.round(v)) : Math.max(0, v));
    // se la riga non era confermata, la riempie anche con il valore dell'altro campo
    if (!s.ok) {
      const altro = t.dataset.campo === 'rip' ? 'kg' : 'rip';
      if (s[altro] == null) s[altro] = valoreInput(card, i, altro);
    }
    await salvaSeduta(sed);
  };

  el.addEventListener('toggle', ricordaRegole, true); // stessa funzione: non si duplica

  el.onkeydown = e => {
    if (e.key === 'Enter' && e.target.dataset.serie != null) { e.preventDefault(); e.target.blur(); }
  };

  el.onclick = async e => {
    const b = e.target.closest('[data-az]');
    if (!b) return;
    const az = b.dataset.az;

    if (az === 'sub') { stato.sub = b.dataset.v; stato.apertaId = null; return app.ridisegna(); }
    if (az === 'sett') { stato.settimana = Number(b.dataset.n); stato.apertaId = null; return app.ridisegna(); }
    if (az === 'sed') { stato.seduta = b.dataset.s; stato.apertaId = null; return app.ridisegna(); }
    if (az === 'apri') {
      const s = getSeduta(b.dataset.id);
      if (!s) return;
      stato.apertaId = s.id; stato.settimana = s.settimana; stato.seduta = s.seduta; stato.sub = 'seduta';
      app.ridisegna();
      window.scrollTo(0, 0);
      return;
    }
    if (az === 'inizia') {
      const altra = S.sedute.find(s => s.stato === 'in-corso');
      if (altra && !confirm(`C'è già una seduta in corso (Sett. ${altra.settimana} · ${altra.seduta}). Ne inizio comunque una nuova?`)) return;
      const nuova = creaSeduta(sch, stato.settimana, stato.seduta);
      await salvaSeduta(nuova);
      stato.apertaId = nuova.id;
      return app.ridisegna();
    }
    if (!sed) return;

    if (az === 'riduzione') {
      sed.riduzione = b.dataset.v;
      for (const slot of def.esercizi) fissaPrescrizione(sed.esercizi[slot.cod], slot, sed.settimana, sed.riduzione);
      await salvaSeduta(sed);
      return app.ridisegna();
    }
    if (az === 'check') {
      const lista = b.dataset.lista, i = Number(b.dataset.i);
      sed[lista] ||= [];
      sed[lista][i] = !sed[lista][i];
      await salvaSeduta(sed);
      b.classList.toggle('on', sed[lista][i]);
      const det = b.closest('details');
      const fatti = sed[lista].filter(Boolean).length;
      const tot = det.querySelectorAll('.check').length;
      const sp = det.querySelector('summary .piccolo');
      sp.textContent = `${fatti}/${tot}`;
      sp.className = `${fatti === tot ? 'ok' : 'ter'} piccolo`;
      return;
    }
    if (az === 'fine') return foglioFine(app, schSed, sed, def);

    const card = b.closest('.es');
    if (!card) return;
    const cod = card.dataset.cod;
    const slot = def.esercizi.find(x => x.cod === cod);
    const voce = sed.esercizi[cod];
    const v = variante(slot, voce.varId);

    if (az === 'passo') {
      const i = Number(b.dataset.i), campo = b.dataset.campo, d = Number(b.dataset.d);
      const inp = card.querySelector(`input[data-serie="${i}"][data-campo="${campo}"]`);
      let val = parseNum(inp.value);
      if (val == null) val = campo === 'rip' ? slot.rip.max : 0;
      else val = Math.max(0, Math.round((val + d) * 100) / 100);
      inp.value = campo === 'rip' ? String(val) : fmtKg(val);
      const s = assicura(voce, i);
      s[campo] = val;
      const altro = campo === 'rip' ? 'kg' : 'rip';
      if (s[altro] == null) s[altro] = valoreInput(card, i, altro);
      await salvaSeduta(sed);
      return;
    }
    if (az === 'conferma') {
      const i = Number(b.dataset.i);
      const s = assicura(voce, i);
      if (s.ok) { s.ok = false; await salvaSeduta(sed); return ridisegnaCard(cod); }
      const kg = v.carico === 'nessuno' ? null : valoreInput(card, i, 'kg');
      const rip = valoreInput(card, i, 'rip');
      if (!rip || rip <= 0) { toast('Scrivi le ripetizioni'); return; }
      if (['bilanciere', 'manubri', 'kettlebell', 'palla', 'altezza'].includes(v.carico) && (kg == null || kg <= 0)) { toast(`Scrivi ${v.carico === 'altezza' ? "l'altezza" : 'i kg'}`); return; }
      Object.assign(s, { kg: kg == null ? (v.carico === 'corpo' ? 0 : null) : kg, rip: Math.round(rip), ok: true, t: Date.now() });
      await salvaSeduta(sed);
      ridisegnaCard(cod);
      avviaRecupero(schSed, def, slot, sed, i);
      return;
    }
    if (az === 'play-rec') {
      sbloccaAudio();
      avviaRecupero(schSed, def, slot, sed, serieOk(voce).length - 1, true);
      return;
    }
    if (az === 'rir') {
      const r = Number(b.dataset.v);
      voce.rirReale = voce.rirReale === r ? null : r;
      await salvaSeduta(sed);
      return ridisegnaCard(cod);
    }
    if (az === 'piu-serie') { voce.extra = (voce.extra || 0) + 1; await salvaSeduta(sed); return ridisegnaCard(cod); }
    if (az === 'meno-serie') {
      voce.extra = Math.max(0, (voce.extra || 0) - 1);
      const righe = righeSerie(voce);
      voce.serie = voce.serie.slice(0, Math.max(righe, serieOk(voce).length));
      await salvaSeduta(sed);
      return ridisegnaCard(cod);
    }
    if (az === 'variante') {
      if (serieOk(voce).length) { toast('Hai già segnato serie con questa variante'); return; }
      voce.varId = b.dataset.var;
      voce.serie = [];
      fissaPrescrizione(voce, slot, sed.settimana, sed.riduzione);
      await salvaSeduta(sed);
      return ridisegnaCard(cod);
    }
  };
}

/** Recupero dopo questo esercizio: nel superset, 45-60" prima del secondo esercizio. */
function recuperoDi(def, slot) {
  if (!slot.superset) return slot.rec;
  const grp = def.esercizi.filter(e => e.superset === slot.superset);
  return grp.indexOf(slot) < grp.length - 1 ? [45, 60] : slot.rec;
}

/**
 * Timer dopo una serie confermata (con la logica dei superset).
 * manuale: avviato col tasto ▶, parte sempre (anche dopo l'ultima serie).
 */
function avviaRecupero(sch, def, slot, sed, i, manuale = false) {
  const nome = s => variante(s, sed.esercizi[s.cod].varId).breve;
  const voce = sed.esercizi[slot.cod];
  const rec = recuperoDi(def, slot);
  let prossimo = '';
  if (slot.superset) {
    const grp = def.esercizi.filter(e => e.superset === slot.superset);
    const idx = grp.indexOf(slot);
    if (idx < grp.length - 1) {
      prossimo = `${grp[idx + 1].cod} ${nome(grp[idx + 1])}`;
    } else if (i + 1 < righeSerie(sed.esercizi[grp[0].cod])) {
      prossimo = `${grp[0].cod} ${nome(grp[0])} · serie ${i + 2}`;
    }
  } else if (i + 1 < righeSerie(voce)) {
    prossimo = `serie ${i + 2}`;
  }
  if (!prossimo) {
    // prossimo esercizio non ancora completato
    const idx = def.esercizi.indexOf(slot);
    const nx = def.esercizi.slice(idx + 1).find(e => serieOk(sed.esercizi[e.cod]).length < (sed.esercizi[e.cod].previste || 0));
    if (nx) prossimo = `${nx.cod} ${nome(nx)}`;
    else if (!manuale) { fermaTimer(); toast('Ultima serie fatta 💪'); return; }
  }
  avviaTimer({ min: rec[0], max: rec[1], titolo: `${slot.cod} ${nome(slot)}`, prossimo });
}

function foglioFine(app, sch, sed, def) {
  const g = giorno(sed.data) || {};
  const min = sed.durata ?? Math.max(1, Math.round((Date.now() - sed.inizio) / 60000));
  const c = conteggioSerie(sed);
  const righe = def.esercizi.map(slot => {
    const voce = sed.esercizi[slot.cod];
    const v = variante(slot, voce.varId);
    const f = serieOk(voce).length;
    return `<div class="lista-riga"><span><span class="cod" style="margin-right:8px">${slot.cod}</span>${esc(v.breve)}</span><span class="${f >= voce.previste ? 'ok' : 'ter'} num">${f}/${voce.previste}</span></div>`;
  }).join('');
  const f = apriFoglio(`
    <div class="griglia-campi">
      <label class="campo"><span>Data effettiva</span><input type="date" id="fine-data" value="${sed.data}" max="${oggiISO()}"></label>
      <label class="campo"><span>Durata</span><div class="input-unita"><input type="text" inputmode="numeric" id="fine-durata" value="${min}"><i>min</i></div></label>
      <label class="campo"><span>Peso del giorno</span><div class="input-unita"><input type="text" inputmode="decimal" id="fine-peso" value="${g.peso != null ? fmtNum(g.peso, 1) : ''}" placeholder="—"><i>kg</i></div></label>
      <label class="campo"><span>Energia (1-5)</span><input type="text" inputmode="numeric" id="fine-energia" value="${g.checkin?.energia ?? ''}" placeholder="—"></label>
    </div>
    <div class="spazio"></div>
    <label class="campo"><span>Note: sensazioni, dolori, cosa cambiare</span><textarea id="fine-note" rows="3">${esc(sed.note || '')}</textarea></label>
    <div class="spazio"></div>
    <div class="card-titolo">Serie fatte / previste <span class="${c.fatte >= c.previste ? 'ok' : 'ter'}">${c.fatte}/${c.previste}</span></div>
    ${righe}
    <div class="spazio"></div>
    <button class="btn btn-acc btn-largo" data-az="salva-fine">${sed.stato === 'in-corso' ? 'Salva e chiudi la seduta' : 'Salva'}</button>
    <div class="spazio-s"></div>
    <button class="btn btn-contorno btn-pericolo btn-largo" data-az="elimina-seduta">${ICONE.cestino} Elimina seduta</button>
  `, {
    titolo: sed.stato === 'in-corso' ? 'Fine seduta' : 'Dettagli seduta',
    onClick: async (e, b, chiudi) => {
      if (b.dataset.az === 'salva-fine') {
        const corpo = f.el;
        const data = corpo.querySelector('#fine-data').value;
        if (!isoValida(data)) { toast('Data non valida'); return; }
        const durataMin = parseNum(corpo.querySelector('#fine-durata').value);
        const peso = parseNum(corpo.querySelector('#fine-peso').value);
        const energia = parseNum(corpo.querySelector('#fine-energia').value);
        sed.data = data;
        sed.durata = durataMin != null ? Math.round(durataMin) : null;
        sed.note = corpo.querySelector('#fine-note').value.trim();
        if (sed.stato === 'in-corso') { sed.stato = 'chiusa'; sed.fine = Date.now(); }
        await salvaSeduta(sed);
        const patch = {};
        if (peso != null && peso > 30 && peso < 250 && peso !== giorno(data)?.peso) patch.peso = Math.round(peso * 10) / 10;
        if (energia != null && energia >= 1 && energia <= 5) patch.checkin = { energia: Math.round(energia) };
        if (Object.keys(patch).length) await aggiornaGiorno(data, patch);
        fermaTimer();
        schermoAcceso(false);
        chiudi();
        toast('Seduta salvata ✓');
        app.ridisegna();
      }
      if (b.dataset.az === 'elimina-seduta') {
        if (!confirm('Eliminare questa seduta? Non si può annullare (a meno di un backup).')) return;
        await eliminaSeduta(sed.id);
        stato.apertaId = null;
        fermaTimer();
        chiudi();
        toast('Seduta eliminata');
        app.ridisegna();
      }
    },
  });
}
