// Report di testo da incollare nella chat con Claude.

import { S, schedaAttiva, schedaPerId, impostazioni, giorno } from './store.js';
import { addGiorni, diffGiorni, intervallo, fmtGM, fmtGMA, fmtGiornoBreve, fmtNum, media, oggiISO } from './util.js';
import { settimanaDi, infoSettimana, durata, attivitaPrevista, sedutaDef, variante, trovaVariante } from './scheda.js';
import { serieOk, fmtSerie, migliore1RM, conteggioSerie, prontoASalire, storico } from './progressione.js';
import { mediaCampo, mediaMobile, valori, baseline, autoregolazione, segnaliDel } from './calcoli.js';

export const SEZIONI = [
  { id: 'allenamenti', nome: 'Allenamenti' },
  { id: 'corpo', nome: 'Corpo' },
  { id: 'salute', nome: 'Salute' },
  { id: 'checkin', nome: 'Check-in' },
  { id: 'segnali', nome: 'Segnali' },
  { id: 'giornalieri', nome: 'Dati giornalieri' },
];

const f1 = v => fmtNum(v, 1);
const f0 = v => fmtNum(v, 0);
const diff = (v, dec = 1) => (v == null ? '—' : Math.abs(v) < 0.5 * 10 ** -dec ? '0' : fmtNum(v, dec, { segno: true }));

function rigaScheda(sch, da, a) {
  if (!sch) return 'Scheda: nessuna';
  const nA = settimanaDi(sch, da), nB = settimanaDi(sch, a);
  if (nB < 1) return `Scheda: non ancora iniziata (inizio ${fmtGMA(sch.dataInizio)})`;
  if (nA > durata(sch)) return `Scheda: conclusa (${durata(sch)} settimane)`;
  const nOra = Math.min(nB, durata(sch));
  const info = infoSettimana(sch, nOra);
  const desc = info ? `${info.fase} (${info.breve})` : '';
  const inizio = Math.max(1, nA);
  return inizio === nOra ? `Scheda: Sett. ${nOra} · ${desc}` : `Scheda: Sett. ${inizio}–${nOra} (sett. ${nOra}: ${desc})`;
}

function sezioneAllenamenti(sch, imp, da, a) {
  const righe = ['ALLENAMENTI'];
  const oggi = oggiISO();
  const giorni = intervallo(da, a).filter(d => d <= oggi);
  let pesiPrev = 0, kickPrev = 0, sparPrev = 0, kick = 0, spar = 0, mob = 0, corsa = 0;
  for (const d of giorni) {
    const att = attivitaPrevista(imp, d);
    if ((att === 'A' || att === 'B') && sch && d >= sch.dataInizio && settimanaDi(sch, d) <= durata(sch)) pesiPrev++;
    if (att === 'kick') kickPrev++;
    if (att === 'sparring') sparPrev++;
    const g = giorno(d)?.attivita || {};
    if (g.kick) kick++;
    if (g.sparring) spar++;
    if (g.mobilita) mob++;
    if (g.corsa) corsa++;
  }
  const sedute = S.sedute.filter(s => s.data >= da && s.data <= a && Object.values(s.esercizi || {}).some(v => serieOk(v).length));
  let r = `Pesi: ${sedute.length}/${pesiPrev} sedute · Kick: ${kick}/${kickPrev} · Sparring: ${spar}/${sparPrev} · Mobilità: ${mob}/${giorni.length}`;
  if (corsa) r += ` · Corsa: ${corsa}`;
  righe.push(r);

  let fatte = 0, previste = 0;
  for (const sed of sedute) {
    const sc = schedaPerId(sed.schedaId) || sch;
    const g = giorno(sed.data) || {};
    const parti = [`- ${fmtGiornoBreve(sed.data)} · Seduta ${sed.seduta}`];
    if (sed.preScheda) parti.push('pre-scheda');
    else parti.push(`sett. ${sed.settimana}`);
    if (sed.riduzione && sed.riduzione !== 'nessuna') parti.push(sed.riduzione === 'gambe' ? 'gambe −1/3' : 'ridotta −1/3');
    parti.push(`${sed.durata != null ? f0(sed.durata) : '—'} min`);
    parti.push(`peso ${g.peso != null ? f1(g.peso) : '—'}`);
    parti.push(`sonno ${g.salute?.sonno != null ? f1(g.salute.sonno) + ' h' : '—'}`);
    parti.push(`energia ${g.checkin?.energia ?? '—'}`);
    righe.push(parti.join(' · '));

    const def = sc ? sedutaDef(sc, sed.seduta) : null;
    const ordine = def ? def.esercizi.map(e => e.cod) : Object.keys(sed.esercizi || {});
    for (const cod of ordine) {
      const voce = sed.esercizi?.[cod];
      if (!voce) continue;
      const slot = def?.esercizi.find(e => e.cod === cod);
      const v = slot ? variante(slot, voce.varId) : { id: voce.varId, breve: voce.varId, carico: 'bilanciere' };
      const ok = serieOk(voce);
      let t = `  ${cod} ${v.breve || v.nome}: `;
      t += ok.length ? fmtSerie(v, ok, slot?.rip) : 'non fatto';
      if (voce.rirReale != null) t += ` (RIR reale ${voce.rirReale})`;
      if (slot && slot.gruppo !== 'Pliometria') {
        const prev = storico(voce.varId, sed)[0];
        t += ` | prev: ${prev ? fmtSerie(v, serieOk(prev.voce), slot.rip) : '—'}`;
      }
      righe.push(t);
    }
    if (sed.note) righe.push(`  Note: "${sed.note.replace(/\s+/g, ' ').trim()}"`);
    const c = conteggioSerie(sed);
    fatte += c.fatte; previste += c.previste;
  }
  if (sedute.length) righe.push(`Serie fatte/previste: ${fatte}/${previste}`);

  // Progressi: 1RM stimato negli esercizi di forza con carico esterno
  const n = diffGiorni(da, a) + 1;
  const daPrima = addGiorni(da, -n), aPrima = addGiorni(da, -1);
  const prog = [];
  const visti = new Set();
  for (const sed of sedute) {
    for (const voce of Object.values(sed.esercizi || {})) {
      if (visti.has(voce.varId)) continue;
      const t = sch && trovaVariante(schedaPerId(sed.schedaId) || sch, voce.varId);
      if (!t || t.slot.gruppo !== 'Forza' || !['bilanciere', 'manubri', 'kettlebell'].includes(t.v.carico)) continue;
      visti.add(voce.varId);
      const nelPeriodo = storico(voce.varId).filter(x => x.seduta.data >= da && x.seduta.data <= a).map(x => migliore1RM(x.voce)).filter(x => x != null);
      if (!nelPeriodo.length) continue;
      const best = Math.max(...nelPeriodo);
      let prima = storico(voce.varId).filter(x => x.seduta.data >= daPrima && x.seduta.data <= aPrima).map(x => migliore1RM(x.voce)).filter(x => x != null);
      if (!prima.length) {
        const ultimoPrima = storico(voce.varId).find(x => x.seduta.data < da);
        if (ultimoPrima) prima = [migliore1RM(ultimoPrima.voce)].filter(x => x != null);
      }
      const ref = prima.length ? Math.max(...prima) : null;
      prog.push(`${t.v.breve} ${f0(best)} (${ref != null ? diff(best - ref, 0) : 'nuovo'})`);
    }
  }
  if (prog.length) righe.push(`Progressi (1RM stimato, vs periodo prima): ${prog.join(', ')}`);

  const pronti = [];
  if (sch) {
    for (const sed of sch.sedute) for (const slot of sed.esercizi) for (const v of slot.varianti) {
      const p = prontoASalire(slot, v, imp);
      if (p && p.ult.seduta.data <= a) pronti.push(`${v.breve} (+${fmtNum(p.inc, 2, { trim: true })} kg)`);
    }
  }
  if (pronti.length) righe.push(`Pronti a salire di carico: ${pronti.join(', ')}`);
  return righe;
}

const MISURE = [
  ['vita', 'vita'], ['fianchi', 'fianchi'], ['petto', 'petto'],
  ['braccio', 'braccio'], ['coscia', 'coscia'], ['collo', 'collo'],
];

function sezioneCorpo(da, a) {
  const righe = ['CORPO'];
  const m7 = mediaMobile('peso', a, 7);
  const p7 = mediaMobile('peso', addGiorni(a, -7), 7);
  const pesate = valori('peso', da, a).length;
  if (m7 == null) righe.push(`Peso: — (pesate nel periodo: ${pesate})`);
  else {
    let r = `Peso: media 7 gg ${f1(m7)} kg (settimana prima ${p7 != null ? f1(p7) : '—'})`;
    if (p7 != null) r += ` → ${diff(m7 - p7)} kg/sett. (${diff(((m7 - p7) / p7) * 100)}%)`;
    r += ` · pesate: ${pesate}`;
    righe.push(r);
    const n = diffGiorni(da, a) + 1;
    if (n > 7) {
      const inizio = mediaMobile('peso', addGiorni(da, 6), 7);
      if (inizio != null) righe.push(`Nel periodo (media 7 gg): ${f1(inizio)} → ${f1(m7)} kg (${diff(m7 - inizio)})`);
    }
  }
  const circ = S.circonferenze.filter(c => c.data <= a);
  const ultima = circ[circ.length - 1];
  if (!ultima) righe.push('Circonferenze: —');
  else if (ultima.data < da) righe.push(`Circonferenze: nessuna misura nel periodo (ultima ${fmtGM(ultima.data)})`);
  else {
    const prec = circ[circ.length - 2];
    const parti = MISURE.filter(([k]) => ultima[k] != null).map(([k, nome]) => {
      const d = prec && prec[k] != null ? ` (${diff(ultima[k] - prec[k])})` : '';
      return `${nome} ${f1(ultima[k])}${d}`;
    });
    righe.push(`Circonferenze (${fmtGM(ultima.data)}${prec ? ' vs ' + fmtGM(prec.data) : ''}): ${parti.join(', ')}`);
  }
  return righe;
}

function sezioneSalute(da, a) {
  const righe = ['SALUTE (media del periodo · mia media 28 gg prima)'];
  const b = k => baseline(k, da).media;
  const sonno = valori('salute.sonno', da, a);
  const corte = sonno.filter(x => x.v < 6.5).length;
  righe.push(`Sonno ${f1(media(sonno.map(x => x.v)))} h (${f1(b('salute.sonno'))}) · notti < 6,5 h: ${corte}/${sonno.length}`);
  righe.push(`HRV ${f0(mediaCampo('salute.hrv', da, a))} ms (${f0(b('salute.hrv'))}) · FC riposo ${f0(mediaCampo('salute.fcr', da, a))} bpm (${f0(b('salute.fcr'))})`);
  const passi = mediaCampo('salute.passi', da, a);
  const wp = valori('salute.walking', da, a);
  const wpTot = wp.reduce((s, x) => s + x.v, 0);
  righe.push(`Passi ${passi != null ? fmtNum(passi, 0, { migliaia: true }) : '—'}/giorno · Walking pad ${f0(wpTot)} min totali (${wp.length ? f0(wpTot / wp.length) : '—'}/giorno)`);
  const spo2 = mediaCampo('salute.spo2', da, a), resp = mediaCampo('salute.resp', da, a);
  if (spo2 != null || resp != null) righe.push(`SpO2 ${spo2 != null ? f0(spo2) + '%' : '—'} · Freq. respiratoria ${resp != null ? f1(resp) + '/min' : '—'}`);
  const giorniSalute = intervallo(da, a).filter(d => giorno(d)?.salute).length;
  righe.push(`Giorni con dati Salute: ${giorniSalute}/${diffGiorni(da, a) + 1}`);
  return righe;
}

function sezioneCheckin(da, a) {
  const righe = ['CHECK-IN (media 1-5)'];
  const m = k => { const v = mediaCampo('checkin.' + k, da, a); return v != null ? f1(v) : '—'; };
  const n = intervallo(da, a).filter(d => giorno(d)?.checkin?.energia != null).length;
  righe.push(`Energia ${m('energia')} · Umore ${m('umore')} · Stress ${m('stress')} · Dolori ${m('dolori')} (${n} check-in)`);
  const dolori = [], note = [];
  for (const d of intervallo(da, a)) {
    const c = giorno(d)?.checkin;
    if (!c) continue;
    if (c.dolori >= 3) dolori.push(`${fmtGM(d)} ${c.dove || 'zona non indicata'} (${c.dolori})`);
    if (c.note) note.push(`${fmtGM(d)} "${c.note.replace(/\s+/g, ' ').trim()}"`);
  }
  righe.push(`Dolori segnalati: ${dolori.length ? dolori.join(', ') : 'nessuno'}`);
  if (note.length) righe.push(`Note: ${note.join(' · ')}`);
  return righe;
}

function sezioneSegnali(da, a) {
  const ar = autoregolazione(a);
  if (!ar.sufficienti) return ['SEGNALI DI AUTOREGOLAZIONE: dati insufficienti (servono almeno 7 giorni)'];
  const nomi = ar.attivi.map(s => s.nome).join(', ');
  const righe = [`SEGNALI DI AUTOREGOLAZIONE: ${ar.attivi.length}/${ar.totale}${nomi ? ` (${nomi})` : ''}`];
  for (const s of ar.attivi) righe.push(`- ${s.dettaglio}`);
  const conAvviso = intervallo(da, a).filter(d => segnaliDel(d).attivi.length >= 2).length;
  righe.push(`Giorni con avviso (≥ 2 segnali): ${conAvviso}/${diffGiorni(da, a) + 1}`);
  return righe;
}

function sezioneGiornalieri(da, a) {
  const righe = ['DATI GIORNALIERI', 'data | peso | sonno | hrv | fcr | passi | wp | E U S D | attività'];
  for (const d of intervallo(da, a)) {
    const g = giorno(d) || {};
    const s = g.salute || {}, c = g.checkin || {}, at = g.attivita || {};
    const act = [];
    for (const sed of S.sedute.filter(x => x.data === d && Object.values(x.esercizi || {}).some(v => serieOk(v).length))) act.push(`pesi ${sed.seduta}`);
    if (at.kick) act.push('kick');
    if (at.sparring) act.push('sparring');
    if (at.mobilita) act.push('mob');
    if (at.corsa) act.push('corsa');
    const eusd = ['energia', 'umore', 'stress', 'dolori'].map(k => c[k] ?? '—').join(' ');
    righe.push([
      fmtGM(d),
      g.peso != null ? f1(g.peso) : '—',
      s.sonno != null ? f1(s.sonno) : '—',
      s.hrv != null ? f0(s.hrv) : '—',
      s.fcr != null ? f0(s.fcr) : '—',
      s.passi != null ? fmtNum(s.passi, 0, { migliaia: true }) : '—',
      s.walking != null ? f0(s.walking) : '—',
      eusd,
      act.length ? act.join('+') : '—',
    ].join(' | '));
  }
  return righe;
}

export function generaReport({ da, a, sezioni }) {
  const sch = schedaAttiva();
  const imp = impostazioni();
  const n = diffGiorni(da, a) + 1;
  const blocchi = [[`LIFEOS REPORT · ${fmtGM(da)}–${fmtGMA(a)} (${n} giorni)`, rigaScheda(sch, da, a)]];
  const on = id => sezioni.includes(id);
  if (on('allenamenti')) blocchi.push(sezioneAllenamenti(sch, imp, da, a));
  if (on('corpo')) blocchi.push(sezioneCorpo(da, a));
  if (on('salute')) blocchi.push(sezioneSalute(da, a));
  if (on('checkin')) blocchi.push(sezioneCheckin(da, a));
  if (on('segnali')) blocchi.push(sezioneSegnali(da, a));
  if (on('giornalieri')) blocchi.push(sezioneGiornalieri(da, a));
  return blocchi.map(b => b.join('\n')).join('\n\n');
}
