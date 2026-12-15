// Logica della scheda: settimana corrente, prescrizioni, attività previste.

import { diffGiorni, giornoSett, addGiorni } from './util.js';

export const ATTIVITA = {
  kick: { nome: 'Kickboxing', breve: 'Kick' },
  sparring: { nome: 'Sparring', breve: 'Sparring' },
  A: { nome: 'Pesi · Seduta A', breve: 'Pesi A' },
  B: { nome: 'Pesi · Seduta B', breve: 'Pesi B' },
  corsa: { nome: 'Corsa Z2', breve: 'Corsa' },
  riposo: { nome: 'Riposo', breve: 'Riposo' },
};

export const GRUPPI = ['Pliometria', 'Stabilità', 'Forza', 'Ipertrofia'];
export const MUSCOLI = ['Petto', 'Dorso', 'Spalle', 'Braccia', 'Quadricipiti', 'Posteriori', 'Polpacci', 'Core', 'Potenza'];
const MUSCOLI_GAMBE = ['Quadricipiti', 'Posteriori', 'Polpacci'];

/** Numero di settimana (1 = prima). Può essere < 1 (prima dell'inizio) o > durata. */
export function settimanaDi(scheda, iso) {
  return Math.floor(diffGiorni(scheda.dataInizio, iso) / 7) + 1;
}
export function durata(scheda) {
  return scheda.settimane.length;
}
export function infoSettimana(scheda, n) {
  return scheda.settimane.find(s => s.n === n) || null;
}
export function dataSeduta(scheda, n, idSeduta, imp) {
  // Giorno della settimana previsto per la seduta (dalla settimana tipo)
  const g = imp.settimanaTipo.indexOf(idSeduta);
  return addGiorni(scheda.dataInizio, (n - 1) * 7 + (g >= 0 ? g : 0));
}
export function sedutaDef(scheda, id) {
  return scheda.sedute.find(s => s.id === id) || null;
}
export function variante(slot, varId) {
  return slot.varianti.find(v => v.id === varId) || slot.varianti[0];
}
export function trovaVariante(scheda, varId) {
  for (const sed of scheda.sedute) for (const slot of sed.esercizi) {
    const v = slot.varianti.find(x => x.id === varId);
    if (v) return { sed, slot, v };
  }
  return null;
}

/** "2-3" → 2 ; "4" → 4 ; null → null */
export function rirMin(s) {
  if (s == null || s === '' || s === '–') return null;
  const n = parseFloat(String(s).split('-')[0]);
  return isFinite(n) ? n : null;
}

export function eGambe(slot, v) {
  return !!v.gambe || MUSCOLI_GAMBE.includes(v.muscolo);
}

/**
 * Prescrizione di uno slot in una settimana.
 * riduzione: 'nessuna' | 'tutto' | 'gambe' → toglie un terzo delle serie.
 */
export function prescrizione(slot, settimana, riduzione = 'nessuna', v = null) {
  const i = Math.min(Math.max(settimana, 1), slot.serie.length) - 1;
  let serie = slot.serie[i];
  const tagliare = riduzione === 'tutto' || (riduzione === 'gambe' && eGambe(slot, v || slot.varianti[0]));
  if (tagliare) serie = Math.max(1, Math.round(serie * 2 / 3));
  const rir = slot.rir ? slot.rir[i] : null;
  return {
    serie,
    serieBase: slot.serie[i],
    rir,
    rirMin: rirMin(rir),
    ripMin: slot.rip.min,
    ripMax: slot.rip.max,
    rec: slot.rec,
  };
}

export function fmtRip(rip) {
  const r = rip.min === rip.max ? `${rip.min}` : `${rip.min}-${rip.max}`;
  const u = rip.unita === 'm' ? ' m' : '';
  return r + u + (rip.lato ? '/lato' : '');
}
export function fmtRec(rec) {
  const f = s => s >= 120 && s % 60 === 0 ? `${s / 60}'` : s >= 120 ? `${Math.floor(s / 60)}'${s % 60}"` : `${s}"`;
  if (rec[0] === rec[1]) return f(rec[0]);
  if (rec[0] >= 120 && rec[1] >= 120 && rec[0] % 60 === 0 && rec[1] % 60 === 0) return `${rec[0] / 60}-${rec[1] / 60}'`;
  return `${rec[0]}-${rec[1]}"`;
}
export function fmtPrescrizione(slot, p) {
  let s = `${p.serie} × ${fmtRip(slot.rip)}`;
  if (p.rir != null) s += ` · RIR ${p.rir}`;
  s += ` · rec ${fmtRec(slot.rec)}`;
  return s;
}

/** Attività prevista per un giorno dalla settimana tipo. */
export function attivitaPrevista(imp, iso) {
  return imp.settimanaTipo[giornoSett(iso)] || 'riposo';
}

/**
 * Prossima seduta di pesi da oggi (incluso): { iso, idSeduta, settimana }.
 * Prima dell'inizio della scheda restituisce la prima seduta.
 */
export function prossimaSeduta(scheda, imp, iso) {
  let d = iso < scheda.dataInizio ? scheda.dataInizio : iso;
  for (let i = 0; i < 14; i++) {
    const a = attivitaPrevista(imp, d);
    if (a === 'A' || a === 'B') {
      const n = settimanaDi(scheda, d);
      if (n > durata(scheda)) return null;
      return { iso: d, idSeduta: a, settimana: n };
    }
    d = addGiorni(d, 1);
  }
  return null;
}

export function etichettaSettimana(scheda, n) {
  const info = infoSettimana(scheda, n);
  return info ? `Settimana ${n} · ${info.fase}` : `Settimana ${n}`;
}
