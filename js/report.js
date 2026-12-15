// Report di testo da incollare nella chat con Claude.

import { S, schedaAttiva, schedaPerId, impostazioni, giorno } from './store.js';
import { addGiorni, diffGiorni, intervallo, fmtGM, fmtGMA, fmtGiornoBreve, fmtNum, media, oggiISO, giornoSett, GIORNI_BREVI } from './util.js';
import { settimanaDi, infoSettimana, durata, attivitaPrevista, sedutaDef, variante, trovaVariante } from './scheda.js';
import { serieOk, fmtSerie, migliore1RM, conteggioSerie, prontoASalire, storico } from './progressione.js';
import { mediaCampo, mediaMobile, valori, baseline, autoregolazione, segnaliDel } from './calcoli.js';
import { riepilogoDieta, giornoDieta, fmtLitri, pianoDieta } from './dieta.js';

export const SEZIONI = [
  { id: 'riepilogo', nome: 'Riepilogo' },
  { id: 'allenamenti', nome: 'Allenamenti' },
  { id: 'dieta', nome: 'Dieta' },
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

const perc = (x, tot) => (tot ? `${Math.round((x / tot) * 100)}%` : '—');
const pl = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`;
/** " · obiettivo 3 L raggiunto 5/7 giorni" (se l'obiettivo è cambiato nel periodo: "2–3 L") */
function rigaObiettivoAcqua(rd) {
  if (!rd.giorniConObiettivo) return '';
  const ob = rd.obMin === rd.obMax ? fmtLitri(rd.obMin) : `${fmtLitri(rd.obMin).replace(' L', '')}–${fmtLitri(rd.obMax)}`;
  return ` · obiettivo ${ob} raggiunto ${rd.acquaOk}/${pl(rd.giorniConObiettivo, 'giorno', 'giorni')}`;
}

function contaAllenamenti(sch, imp, da, a) {
  const oggi = oggiISO();
  const giorni = intervallo(da, a).filter(d => d <= oggi);
  const c = { giorni: giorni.length, pesiPrev: 0, kickPrev: 0, sparPrev: 0, kick: 0, spar: 0, mob: 0, corsa: 0, serieF: 0, serieP: 0 };
  for (const d of giorni) {
    const att = attivitaPrevista(imp, d);
    if ((att === 'A' || att === 'B') && sch && d >= sch.dataInizio && settimanaDi(sch, d) <= durata(sch)) c.pesiPrev++;
    if (att === 'kick') c.kickPrev++;
    if (att === 'sparring') c.sparPrev++;
    const g = giorno(d)?.attivita || {};
    if (g.kick) c.kick++;
    if (g.sparring) c.spar++;
    if (g.mobilita) c.mob++;
    if (g.corsa) c.corsa++;
  }
  c.sedute = S.sedute.filter(s => s.data >= da && s.data <= a && Object.values(s.esercizi || {}).some(v => serieOk(v).length));
  for (const sed of c.sedute) { const k = conteggioSerie(sed); c.serieF += k.fatte; c.serieP += k.previste; }
  c.segnate = c.kick + c.spar + c.mob + c.corsa > 0;
  return c;
}

/** Kick e sparring: segnati a mano (vecchi dati) oppure, se non segnati, dal programma della settimana. */
function rigaAltriAllenamenti(c, maiuscole) {
  const K = maiuscole ? 'Kick: ' : 'kick ', Sp = maiuscole ? 'Sparring: ' : 'sparring ';
  if (!c.segnate) return `${K}${c.kickPrev} · ${Sp}${c.sparPrev} (da programma)`;
  let r = `${K}${c.kick}/${c.kickPrev} · ${Sp}${c.spar}/${c.sparPrev} · ${maiuscole ? 'Mobilità: ' : 'mobilità '}${c.mob}${maiuscole ? '/' + c.giorni : ''}`;
  if (c.corsa) r += ` · ${maiuscole ? 'Corsa: ' : 'corsa '}${c.corsa}`;
  return r;
}

function sezioneRiepilogo(sch, imp, da, a, nPeriodo) {
  const righe = ['RIEPILOGO'];
  const n = nPeriodo || diffGiorni(da, a) + 1;
  const pes = valori('peso', da, a).map(x => x.v);
  const pesPrima = valori('peso', addGiorni(da, -n), addGiorni(da, -1)).map(x => x.v);
  if (pes.length) {
    const m = media(pes), mp = pesPrima.length ? media(pesPrima) : null;
    righe.push(`Peso: media ${f1(m)} kg${mp != null ? ` (${n === 7 ? 'settimana' : 'periodo'} prima ${f1(mp)} → ${diff(m - mp)} kg)` : ''} · min ${f1(Math.min(...pes))} · max ${f1(Math.max(...pes))} · pesate ${pes.length}`);
  } else righe.push('Peso: nessuna pesata nel periodo');

  const c = contaAllenamenti(sch, imp, da, a);
  let r = `Allenamento: pesi ${c.sedute.length}/${c.pesiPrev} · ${rigaAltriAllenamenti(c, false)}`;
  if (c.serieP) r += ` · serie ${c.serieF}/${c.serieP} (${perc(c.serieF, c.serieP)})`;
  righe.push(r);

  const rd = riepilogoDieta(da, a);
  if (rd.previsti) {
    righe.push(`Dieta: ${rd.ok}/${rd.previsti} pasti come da piano (${perc(rd.ok, rd.previsti)}) · ${pl(rd.mod, 'modificato', 'modificati')} · ${pl(rd.no, 'saltato', 'saltati')}${rd.nonSegnati ? ` · ${pl(rd.nonSegnati, 'non segnato', 'non segnati')}` : ''}${rd.extra.length ? ` · fuori piano ${pl(rd.extra.length, 'giorno', 'giorni')}` : ''}`);
  } else if (!rd.piano) righe.push('Dieta: nessun piano caricato');
  if (rd.acqua.length) {
    righe.push(`Acqua: media ${fmtLitri(media(rd.acqua))}/giorno${rigaObiettivoAcqua(rd)}`);
  }

  const sonno = mediaCampo('salute.sonno', da, a), hrv = mediaCampo('salute.hrv', da, a), passi = mediaCampo('salute.passi', da, a);
  const bh = baseline('salute.hrv', da).media;
  if (sonno != null || hrv != null || passi != null) {
    righe.push(`Recupero: sonno ${sonno != null ? f1(sonno) + ' h' : '—'} · HRV ${hrv != null ? f0(hrv) + ' ms' : '—'}${bh != null && hrv != null ? ` (mia media ${f0(bh)})` : ''} · passi ${passi != null ? fmtNum(passi, 0, { migliaia: true }) : '—'}/giorno`);
  }
  const m = k => { const v = mediaCampo('checkin.' + k, da, a); return v != null ? f1(v) : '—'; };
  if (mediaCampo('checkin.energia', da, a) != null) righe.push(`Check-in: energia ${m('energia')} · umore ${m('umore')} · stress ${m('stress')} · dolori ${m('dolori')}`);
  return righe;
}

function sezioneDieta(da, a) {
  const rd = riepilogoDieta(da, a);
  const p = rd.piano || pianoDieta();
  if (!rd.giorni) return [p ? 'DIETA: nessun giorno segnato nel periodo' : 'DIETA: nessun piano caricato'];
  const righe = [`DIETA${p ? ` · piano "${p.nome}"` : ''}`];
  if (rd.previsti) {
    righe.push(`Pasti: ${rd.ok}/${rd.previsti} come da piano (${perc(rd.ok, rd.previsti)}) · ${pl(rd.mod, 'modificato', 'modificati')} · ${pl(rd.no, 'saltato', 'saltati')} · ${pl(rd.nonSegnati, 'non segnato', 'non segnati')}`);
    const perPasto = [...rd.perPasto.entries()].filter(([, c]) => c.tot || c.ok || c.mod || c.no).map(([nome, c]) => {
      const extra = [c.mod ? `${c.mod} mod.` : '', c.no ? `${c.no} salt.` : ''].filter(Boolean).join(', ');
      return `${nome} ${c.ok}/${c.tot}${extra ? ` (${extra})` : ''}`;
    });
    if (perPasto.length) righe.push(`Per pasto (come da piano/previsti): ${perPasto.join(' · ')}`);
  }
  const ev = rd.eventi.filter(e => e.s !== 'opz');
  if (ev.length) {
    righe.push('Modifiche e pasti saltati:');
    for (const e of ev) righe.push(`- ${fmtGiornoBreve(e.data)} · ${e.pasto} ${e.s === 'mod' ? 'modificato' : 'saltato'}${e.nota ? `: "${e.nota.replace(/\s+/g, ' ').trim()}"` : ''}`);
  }
  const opz = rd.eventi.filter(e => e.s === 'opz');
  if (opz.length) righe.push(`Alternative scelte: ${opz.map(e => `${fmtGM(e.data)} ${e.pasto} ${e.nota.replace(/^Opzione /, 'opz. ')}`).join(' · ')}`);
  if (rd.extra.length) {
    righe.push('Fuori piano:');
    for (const x of rd.extra) righe.push(`- ${fmtGiornoBreve(x.data)}: "${x.testo.replace(/\s+/g, ' ').trim()}"`);
  }
  if (rd.acqua.length) {
    const tot = rd.acqua.reduce((s, x) => s + x, 0);
    righe.push(`Acqua: media ${fmtLitri(tot / rd.acqua.length)}/giorno (${pl(rd.acqua.length, 'giorno segnato', 'giorni segnati')}) · totale ${fmtLitri(tot)}${rigaObiettivoAcqua(rd)}`);
  } else righe.push('Acqua: non segnata');
  return righe;
}

function sezioneAllenamenti(sch, imp, da, a) {
  const righe = ['ALLENAMENTI'];
  const c = contaAllenamenti(sch, imp, da, a);
  const sedute = c.sedute;
  righe.push(`Pesi: ${sedute.length}/${c.pesiPrev} sedute · ${rigaAltriAllenamenti(c, true)}`);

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
  const righe = ['DATI GIORNALIERI', 'data | peso | sonno | hrv | fcr | passi | wp | E U S D | pasti | acqua | attività'];
  for (const d of intervallo(da, a)) {
    const g = giorno(d) || {};
    const gd = giornoDieta(d);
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
      gd.tot && gd.segnati ? `${gd.ok + gd.mod}/${gd.tot}${gd.mod ? ` (${gd.mod} mod)` : ''}` : '—',
      gd.acqua ? fmtLitri(gd.acqua).replace(' L', '') : '—',
      act.length ? act.join('+') : '—',
    ].join(' | '));
  }
  return righe;
}

export function generaReport({ da, a, sezioni }) {
  const sch = schedaAttiva();
  const imp = impostazioni();
  const n = diffGiorni(da, a) + 1;
  const settimana = n === 7 && giornoSett(da) === 0;
  const titolo = settimana
    ? `LIFEOS REPORT SETTIMANALE · ${GIORNI_BREVI[0]} ${fmtGM(da)} – ${GIORNI_BREVI[6]} ${fmtGMA(a)}`
    : `LIFEOS REPORT · ${fmtGM(da)}–${fmtGMA(a)} (${n} giorni)`;
  const blocchi = [[titolo, rigaScheda(sch, da, a)]];
  // per una settimana non ancora finita uso i giorni fino a oggi
  const oggi = oggiISO();
  const ad = a > oggi && da <= oggi ? oggi : a;
  if (ad !== a) blocchi[0].push(`(settimana in corso: dati fino a ${fmtGiornoBreve(ad)})`);
  const on = id => sezioni.includes(id);
  if (on('riepilogo')) blocchi.push(sezioneRiepilogo(sch, imp, da, ad, n));
  if (on('allenamenti')) blocchi.push(sezioneAllenamenti(sch, imp, da, ad));
  if (on('dieta')) blocchi.push(sezioneDieta(da, ad));
  if (on('corpo')) blocchi.push(sezioneCorpo(da, ad));
  if (on('salute')) blocchi.push(sezioneSalute(da, ad));
  if (on('checkin')) blocchi.push(sezioneCheckin(da, ad));
  if (on('segnali')) blocchi.push(sezioneSegnali(da, ad));
  if (on('giornalieri')) blocchi.push(sezioneGiornalieri(da, ad));
  return blocchi.map(b => b.join('\n')).join('\n\n');
}
