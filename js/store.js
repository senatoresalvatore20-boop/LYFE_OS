// Stato dell'app in memoria + salvataggio su IndexedDB.
// I dati sono pochi (qualche migliaio di record in un anno): li teniamo tutti in memoria
// e scriviamo su disco a ogni modifica.

import * as db from './db.js';
import { clona, uid, isoValida } from './util.js';
import { VERSIONE } from './versione.js';

// Versione dello schema dei DATI. Se un giorno cambi la forma dei record,
// aumenta questo numero e aggiungi la funzione in MIGRAZIONI.
export const SCHEMA_DATI = 1;

// Ogni migrazione riceve i dati "grezzi" (come nel backup) della versione precedente
// e restituisce quelli nuovi. Si usano sia all'avvio sia quando importi un backup vecchio.
export const MIGRAZIONI = {
  // 2: dati => { for (const g of dati.giorni) { ... } return dati; },
};

export function migraDati(dati, daVersione) {
  let v = daVersione || 1;
  let d = dati;
  while (v < SCHEMA_DATI) {
    v++;
    if (MIGRAZIONI[v]) d = MIGRAZIONI[v](d);
  }
  return d;
}

export const SCHEDE_INCLUSE = ['data/scheda-2027-a.json'];

export const IMPOSTAZIONI_DEFAULT = {
  // 0 = lunedì. Valori: kick, sparring, A, B, corsa, riposo
  settimanaTipo: ['kick', 'A', 'kick', 'sparring', 'kick', 'B', 'riposo'],
  noteGiorno: ['', '', 'Corsa Z2 facoltativa: saltala finché sei in deficit.', '', '', '', ''],
  dateInizio: {},   // { [idScheda]: 'AAAA-MM-GG' } sostituisce la data scritta nella scheda
  incrementi: {},   // { [idVariante]: kg } sostituisce l'incremento scritto nella scheda
  schedaAttiva: null,
  suonoTimer: true,
};

export const S = {
  giorni: new Map(),
  sedute: [],
  circonferenze: [],
  schede: [],
  meta: {},
};

function ordinaSedute() {
  S.sedute.sort((a, b) => (a.data + (a.inizio || 0)).localeCompare(b.data + (b.inizio || 0)) || (a.inizio || 0) - (b.inizio || 0));
}
function ordinaCirc() {
  S.circonferenze.sort((a, b) => a.data.localeCompare(b.data));
}

export async function carica() {
  await db.apri();
  const [giorni, sedute, circ, schede, meta] = await Promise.all(
    ['giorni', 'sedute', 'circonferenze', 'schede', 'meta'].map(n => db.tutti(n)));
  applicaInMemoria({ giorni, sedute, circonferenze: circ, schede, meta });

  const v = S.meta.schema;
  if (v == null) {
    await setMeta('schema', SCHEMA_DATI);
    if (!S.meta.creato) await setMeta('creato', Date.now());
  } else if (v < SCHEMA_DATI) {
    const dati = migraDati(datiGrezzi(), v);
    await scriviTutto(dati);
    await setMeta('schema', SCHEMA_DATI);
  }
  await caricaSchedeIncluse();
}

function applicaInMemoria(d) {
  S.giorni = new Map((d.giorni || []).map(g => [g.data, g]));
  S.sedute = d.sedute || [];
  S.circonferenze = d.circonferenze || [];
  S.schede = d.schede || [];
  S.meta = Object.fromEntries((d.meta || []).map(m => [m.chiave, m.valore]));
  ordinaSedute();
  ordinaCirc();
}

/** Carica (o aggiorna) le schede incluse nell'app. Le schede importate non vengono toccate. */
async function caricaSchedeIncluse() {
  for (const url of SCHEDE_INCLUSE) {
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok) continue;
      const sch = await r.json();
      const esistente = S.schede.find(s => s.id === sch.id);
      if (!esistente || (sch.revisione || 0) > (esistente.revisione || 0)) {
        const rec = { ...sch, inclusa: true, aggiunta: esistente?.aggiunta || Date.now() };
        await salvaScheda(rec);
      }
    } catch (e) {
      console.warn('Scheda non caricata', url, e);
    }
  }
  const imp = impostazioni();
  if (!imp.schedaAttiva || !S.schede.some(s => s.id === imp.schedaAttiva)) {
    if (S.schede.length) await salvaImpostazioni({ schedaAttiva: S.schede[0].id });
  }
}

// ---------- Meta e impostazioni ----------
export async function setMeta(chiave, valore) {
  S.meta[chiave] = valore;
  await db.metti('meta', { chiave, valore });
}

export function impostazioni() {
  const salvate = S.meta.impostazioni || {};
  return {
    ...IMPOSTAZIONI_DEFAULT,
    ...salvate,
    dateInizio: { ...(salvate.dateInizio || {}) },
    incrementi: { ...(salvate.incrementi || {}) },
    settimanaTipo: salvate.settimanaTipo || [...IMPOSTAZIONI_DEFAULT.settimanaTipo],
    noteGiorno: salvate.noteGiorno || [...IMPOSTAZIONI_DEFAULT.noteGiorno],
  };
}
export async function salvaImpostazioni(patch) {
  await setMeta('impostazioni', { ...impostazioni(), ...patch });
}

// ---------- Schede ----------
export function schedaAttiva() {
  const imp = impostazioni();
  const s = S.schede.find(x => x.id === imp.schedaAttiva) || S.schede[0];
  if (!s) return null;
  return { ...s, dataInizio: imp.dateInizio[s.id] || s.dataInizio };
}
export function schedaPerId(id) {
  const s = S.schede.find(x => x.id === id);
  if (!s) return null;
  const imp = impostazioni();
  return { ...s, dataInizio: imp.dateInizio[s.id] || s.dataInizio };
}
export async function salvaScheda(sch) {
  const i = S.schede.findIndex(s => s.id === sch.id);
  if (i >= 0) S.schede[i] = sch; else S.schede.push(sch);
  await db.metti('schede', sch);
}
export async function eliminaScheda(id) {
  S.schede = S.schede.filter(s => s.id !== id);
  await db.togli('schede', id);
}

// ---------- Giorni ----------
export function giorno(iso) {
  return S.giorni.get(iso) || null;
}

// Unione: undefined non cambia nulla, null cancella il valore.
function applicaPatch(base, patch) {
  const out = { ...(base || {}) };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v === undefined) continue;
    if (v === null) { delete out[k]; continue; }
    if (typeof v === 'object' && !Array.isArray(v)) {
      const sub = applicaPatch(out[k], v);
      if (Object.keys(sub).length) out[k] = sub; else delete out[k];
    } else out[k] = v;
  }
  return out;
}

export async function aggiornaGiorno(iso, patch) {
  if (!isoValida(iso)) throw new Error('Data non valida: ' + iso);
  const g = applicaPatch(giorno(iso) || { data: iso }, patch);
  g.data = iso;
  g.agg = Date.now();
  S.giorni.set(iso, g);
  await db.metti('giorni', g);
  return g;
}

// ---------- Sedute ----------
export function seduta(id) {
  return S.sedute.find(s => s.id === id) || null;
}
export async function salvaSeduta(s) {
  s.agg = Date.now();
  const i = S.sedute.findIndex(x => x.id === s.id);
  if (i >= 0) S.sedute[i] = s; else S.sedute.push(s);
  ordinaSedute();
  await db.metti('sedute', s);
  return s;
}
export async function eliminaSeduta(id) {
  S.sedute = S.sedute.filter(s => s.id !== id);
  await db.togli('sedute', id);
}

// ---------- Circonferenze ----------
export async function salvaCirconferenze(rec) {
  rec.agg = Date.now();
  const i = S.circonferenze.findIndex(c => c.data === rec.data);
  if (i >= 0) S.circonferenze[i] = rec; else S.circonferenze.push(rec);
  ordinaCirc();
  await db.metti('circonferenze', rec);
}
export async function eliminaCirconferenze(data) {
  S.circonferenze = S.circonferenze.filter(c => c.data !== data);
  await db.togli('circonferenze', data);
}

// ---------- Esporta / importa ----------
/** I dati così come finiscono nel backup. */
export function datiGrezzi() {
  return {
    giorni: [...S.giorni.values()].map(clona),
    sedute: S.sedute.map(clona),
    circonferenze: S.circonferenze.map(clona),
    schede: S.schede.map(clona),
    meta: Object.entries(S.meta).map(([chiave, valore]) => ({ chiave, valore: clona(valore) })),
  };
}

export function creaBackup() {
  return {
    app: 'LifeOS',
    tipo: 'backup',
    schema: SCHEMA_DATI,
    versioneApp: VERSIONE,
    creato: new Date().toISOString(),
    dati: datiGrezzi(),
  };
}

async function scriviTutto(dati) {
  await db.riscrivi({
    giorni: dati.giorni || [],
    sedute: dati.sedute || [],
    circonferenze: dati.circonferenze || [],
    schede: dati.schede || [],
    meta: dati.meta || [],
  });
  applicaInMemoria(dati);
}

/** Sostituisce tutto (dopo una copia automatica dello stato attuale). */
export async function sostituisciTutto(dati) {
  await salvaCopia('Prima di sostituire con un backup');
  const ultimoBackup = S.meta.ultimoBackup;
  await scriviTutto(dati);
  if (ultimoBackup && !S.meta.ultimoBackup) await setMeta('ultimoBackup', ultimoBackup);
  await setMeta('schema', SCHEMA_DATI);
  await caricaSchedeIncluse();
}

// Unisce due record: il più recente vince, ma i campi che mancano nel più recente
// vengono presi dall'altro.
function unisciRecord(a, b) {
  const [vecchio, nuovo] = (b.agg || 0) >= (a.agg || 0) ? [a, b] : [b, a];
  const out = clona(vecchio);
  for (const [k, v] of Object.entries(nuovo)) {
    if (v == null) continue;
    if (typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
      out[k] = { ...out[k] };
      for (const [k2, v2] of Object.entries(v)) if (v2 != null) out[k][k2] = clona(v2);
    } else out[k] = clona(v);
  }
  return out;
}

/** Unisce un backup ai dati attuali. Restituisce quanti record sono stati aggiunti o aggiornati. */
export async function unisci(dati) {
  const conta = { giorni: 0, sedute: 0, circonferenze: 0, schede: 0 };
  const scrivi = { giorni: [], sedute: [], circonferenze: [], schede: [], meta: [] };

  for (const g of dati.giorni || []) {
    const loc = S.giorni.get(g.data);
    const out = loc ? unisciRecord(loc, g) : g;
    if (!loc || JSON.stringify(out) !== JSON.stringify(loc)) { scrivi.giorni.push(out); conta.giorni++; }
  }
  for (const s of dati.sedute || []) {
    const loc = S.sedute.find(x => x.id === s.id);
    if (!loc || (s.agg || 0) > (loc.agg || 0)) { scrivi.sedute.push(s); conta.sedute++; }
  }
  for (const c of dati.circonferenze || []) {
    const loc = S.circonferenze.find(x => x.data === c.data);
    const out = loc ? unisciRecord(loc, c) : c;
    if (!loc || JSON.stringify(out) !== JSON.stringify(loc)) { scrivi.circonferenze.push(out); conta.circonferenze++; }
  }
  for (const s of dati.schede || []) {
    if (!S.schede.some(x => x.id === s.id)) { scrivi.schede.push(s); conta.schede++; }
  }
  // Impostazioni: restano le tue; dal backup prendo solo ciò che qui manca.
  const metaImp = (dati.meta || []).find(m => m.chiave === 'impostazioni');
  if (metaImp) {
    const loc = S.meta.impostazioni || {};
    const imp = { ...metaImp.valore, ...loc,
      dateInizio: { ...(metaImp.valore.dateInizio || {}), ...(loc.dateInizio || {}) },
      incrementi: { ...(metaImp.valore.incrementi || {}), ...(loc.incrementi || {}) } };
    scrivi.meta.push({ chiave: 'impostazioni', valore: imp });
  }
  // Piano dieta: vince il più recente
  const metaDieta = (dati.meta || []).find(m => m.chiave === 'pianoDieta');
  if (metaDieta?.valore && (metaDieta.valore.agg || 0) > (S.meta.pianoDieta?.agg || 0)) {
    scrivi.meta.push({ chiave: 'pianoDieta', valore: metaDieta.valore });
  }
  const metaBk = (dati.meta || []).find(m => m.chiave === 'ultimoBackup');
  if (metaBk && (metaBk.valore || 0) > (S.meta.ultimoBackup || 0)) {
    scrivi.meta.push({ chiave: 'ultimoBackup', valore: metaBk.valore });
  }

  await db.mettiMolti(scrivi);
  for (const g of scrivi.giorni) S.giorni.set(g.data, g);
  for (const s of scrivi.sedute) {
    const i = S.sedute.findIndex(x => x.id === s.id);
    if (i >= 0) S.sedute[i] = s; else S.sedute.push(s);
  }
  for (const c of scrivi.circonferenze) {
    const i = S.circonferenze.findIndex(x => x.data === c.data);
    if (i >= 0) S.circonferenze[i] = c; else S.circonferenze.push(c);
  }
  S.schede.push(...scrivi.schede);
  for (const m of scrivi.meta) S.meta[m.chiave] = m.valore;
  ordinaSedute();
  ordinaCirc();
  return conta;
}

// ---------- Copie automatiche ----------
const MAX_COPIE = 5;

export async function salvaCopia(motivo) {
  const copia = { id: uid(), ts: Date.now(), motivo, backup: creaBackup() };
  await db.metti('copie', copia);
  const tutte = (await db.tutti('copie')).sort((a, b) => b.ts - a.ts);
  for (const vecchia of tutte.slice(MAX_COPIE)) await db.togli('copie', vecchia.id);
  return copia;
}
export async function elencoCopie() {
  return (await db.tutti('copie')).sort((a, b) => b.ts - a.ts);
}
export async function eliminaCopie() {
  await db.riscrivi({ copie: [] });
}

/** Cancella tutti i dati (resta solo la copia automatica fatta un attimo prima). */
export async function cancellaTutto() {
  await salvaCopia('Prima di cancellare tutti i dati');
  await scriviTutto({ giorni: [], sedute: [], circonferenze: [], schede: [], meta: [] });
  await setMeta('schema', SCHEMA_DATI);
  await setMeta('creato', Date.now());
  await caricaSchedeIncluse();
}
