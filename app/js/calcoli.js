// Calcoli sui dati giornalieri: medie, medie mobili, segnali di autoregolazione.

import { S, schedaPerId } from './store.js';
import { addGiorni, media, devStd, intervallo } from './util.js';
import { migliore1RM, serieOk } from './progressione.js';
import { trovaVariante } from './scheda.js';

/** Legge un campo da un giorno: 'peso', 'salute.hrv', 'checkin.energia'... */
export function campo(iso, percorso) {
  const g = S.giorni.get(iso);
  if (!g) return null;
  let v = g;
  for (const k of percorso.split('.')) { v = v?.[k]; if (v == null) return null; }
  return typeof v === 'number' ? v : null;
}

/** Valori di un campo in un intervallo di date (inclusi), solo quelli presenti. */
export function valori(percorso, da, a) {
  const out = [];
  for (const d of intervallo(da, a)) {
    const v = campo(d, percorso);
    if (v != null) out.push({ data: d, v });
  }
  return out;
}

export function mediaCampo(percorso, da, a) {
  return media(valori(percorso, da, a).map(x => x.v));
}

/** Media mobile "all'indietro" di n giorni che finisce in iso (inclusa). */
export function mediaMobile(percorso, iso, n) {
  return mediaCampo(percorso, addGiorni(iso, -(n - 1)), iso);
}

/** Media e deviazione standard dei 28 giorni PRIMA di iso (iso escluso). */
export function baseline(percorso, iso, n = 28) {
  const v = valori(percorso, addGiorni(iso, -n), addGiorni(iso, -1)).map(x => x.v);
  return { media: media(v), ds: devStd(v), n: v.length };
}

/** Tutte le date che hanno almeno un dato. */
export function dateConDati() {
  return [...S.giorni.keys()].sort();
}

function giorniConDati(da, a) {
  let n = 0;
  for (const d of intervallo(da, a)) {
    const g = S.giorni.get(d);
    if (g && (g.salute || g.checkin || g.peso != null)) n++;
  }
  return n;
}

// ---------- Autoregolazione ----------
// 4 segnali (come nel PDF): sonno · HRV o FC a riposo · carichi · energia.
export const SEGNALI = [
  { id: 'sonno', nome: 'sonno' },
  { id: 'cuore', nome: 'HRV / FC riposo' },
  { id: 'carichi', nome: 'carichi' },
  { id: 'energia', nome: 'energia' },
];

const SOGLIA_SONNO = 6.5;
const CALO_CARICHI = 0.02; // 2%

function segnaleSonno(iso) {
  const notti = [0, 1, 2].map(i => campo(addGiorni(iso, -i), 'salute.sonno')).filter(v => v != null);
  const corte = notti.filter(v => v < SOGLIA_SONNO).length;
  return corte >= 2 ? `${corte} notti su 3 sotto 6,5 h` : null;
}

function segnaleCuore(iso) {
  const motivi = [];
  // HRV: sotto la media dei 28 giorni precedenti in tutti e 3 gli ultimi giorni
  const bh = baseline('salute.hrv', addGiorni(iso, -2));
  if (bh.n >= 7) {
    const ult = [0, 1, 2].map(i => campo(addGiorni(iso, -i), 'salute.hrv'));
    if (ult.every(v => v != null && v < bh.media)) motivi.push('HRV sotto la media da 3 giorni');
  }
  // FC a riposo: almeno 2 degli ultimi 3 giorni ≥ media + 5
  const bf = baseline('salute.fcr', addGiorni(iso, -2));
  if (bf.n >= 7) {
    const alte = [0, 1, 2].map(i => campo(addGiorni(iso, -i), 'salute.fcr')).filter(v => v != null && v >= bf.media + 5).length;
    if (alte >= 2) motivi.push('FC a riposo +5 bpm sulla media');
  }
  return motivi.length ? motivi.join(' e ') : null;
}

/** Una seduta è "in calo" se la maggior parte degli esercizi di forza perde più del 2% di 1RM stimato. */
function sedutaInCalo(sed) {
  const sch = schedaPerId(sed.schedaId);
  if (!sch) return null;
  let confrontati = 0, calati = 0;
  for (const voce of Object.values(sed.esercizi || {})) {
    const t = trovaVariante(sch, voce.varId);
    if (!t || t.slot.gruppo !== 'Forza' || !['bilanciere', 'manubri', 'kettlebell'].includes(t.v.carico)) continue;
    const ora = migliore1RM(voce);
    if (ora == null) continue;
    // seduta precedente con la stessa variante
    let prima = null;
    for (const s of S.sedute) {
      if (s.id === sed.id || s.data > sed.data || (s.data === sed.data && (s.inizio || 0) >= (sed.inizio || 0))) continue;
      const vv = Object.values(s.esercizi || {}).find(x => x.varId === voce.varId && serieOk(x).length);
      if (vv) prima = vv;
    }
    if (!prima) continue;
    const pre = migliore1RM(prima);
    if (pre == null) continue;
    // "a parità di RIR": se oggi ti sei tenuto volutamente più lontano dal cedimento, non conta
    if (voce.rirReale != null && prima.rirReale != null && voce.rirReale > prima.rirReale) continue;
    confrontati++;
    if (ora < pre * (1 - CALO_CARICHI)) calati++;
  }
  if (!confrontati) return null;
  return calati * 2 > confrontati;
}

function segnaleCarichi(iso) {
  const sch = (id) => schedaPerId(id);
  const valide = S.sedute.filter(s => {
    if (s.data > iso || s.preScheda) return false;
    const x = sch(s.schedaId);
    if (!x) return false;
    if ((x.settimaneTrovaCarichi || []).includes(s.settimana)) return false;
    if ((x.settimaneScarico || []).includes(s.settimana)) return false;
    return Object.values(s.esercizi || {}).some(v => serieOk(v).length);
  });
  const ultime = valide.slice(-2);
  if (ultime.length < 2) return null;
  const esiti = ultime.map(sedutaInCalo);
  return esiti.every(e => e === true) ? 'carichi in calo nelle ultime 2 sedute' : null;
}

function segnaleEnergia(iso) {
  const e = [0, 1, 2].map(i => campo(addGiorni(iso, -i), 'checkin.energia'));
  return e.every(v => v != null && v <= 2) ? 'energia ≤ 2 da 3 giorni' : null;
}

/** Segnali attivi in un giorno (senza il controllo di persistenza). */
export function segnaliDel(iso) {
  const sufficienti = giorniConDati(addGiorni(iso, -27), iso) >= 7;
  if (!sufficienti) return { sufficienti, attivi: [] };
  const attivi = [];
  const r = {
    sonno: segnaleSonno(iso),
    cuore: segnaleCuore(iso),
    carichi: segnaleCarichi(iso),
    energia: segnaleEnergia(iso),
  };
  for (const s of SEGNALI) if (r[s.id]) attivi.push({ ...s, dettaglio: r[s.id] });
  return { sufficienti, attivi };
}

/** Segnali + avviso finale per un giorno. */
export function autoregolazione(iso) {
  const oggi = segnaliDel(iso);
  let avviso = null;
  if (oggi.attivi.length >= 2) {
    avviso = 'riduci';
    // Se durano da più di una settimana (8 giorni di fila con almeno 2 segnali)
    let persistenti = true;
    for (let i = 1; i <= 7; i++) {
      if (segnaliDel(addGiorni(iso, -i)).attivi.length < 2) { persistenti = false; break; }
    }
    if (persistenti) avviso = 'scarico';
  }
  return { ...oggi, totale: SEGNALI.length, avviso };
}

export const MESSAGGI_AVVISO = {
  riduci: 'Togli un terzo delle serie nella prossima seduta (non i carichi).',
  scarico: 'I segnali durano da più di una settimana: valuta di anticipare lo scarico.',
};
