// Dieta: il TUO piano (scritto da te o dal nutrizionista) e il registro di ogni giorno.
// LifeOS non suggerisce cibi né calorie: segna solo cosa era previsto e cosa hai fatto.
//
// Il piano sta nell'archivio del dispositivo (meta "pianoDieta").
// Il piano incluso (data/dieta.txt) entra da solo al primo avvio e ogni volta che quel file
// cambia; nel frattempo le modifiche fatte nell'app restano.
// Registro del giorno, dentro il record "giorni":
//   dieta: { pasti: { [idPasto]: { s: 'ok'|'mod'|'no', n: nome, o?: opzione, nota? } },
//            tot: pasti previsti quel giorno, schema: id, acqua: ml, extra: testo }

import { S, setMeta, giorno, aggiornaGiorno } from './store.js';
import { giornoSett, intervallo, oggiISO, fmtNum } from './util.js';
import { parseData } from './parser-salute.js';

export const FORMATO_DIETA = 'lifeos-dieta';
export const STATI = {
  ok: { nome: 'Fatto', lungo: 'come da piano' },
  mod: { nome: 'Modificato', lungo: 'modificato' },
  no: { nome: 'Saltato', lungo: 'saltato' },
};
const GIORNI_CHIAVI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
const PAROLE_PASTO = /^(colazione|spuntino|merenda|pranzo|cena|snack|pre[- ]?(allenamento|workout|nanna|letto)|post[- ]?(allenamento|workout)|dopo cena|prima di dormire|pasto\s*\d+)\b/i;
const LETTERE = 'ABCDEFGH';

// ---------- Piano ----------
export function pianoDieta() {
  return S.meta.pianoDieta || null;
}

export async function salvaPianoDieta(piano) {
  const vecchio = pianoDieta();
  const p = { ...piano, formato: FORMATO_DIETA, formatoVersione: 1, creato: vecchio?.creato || piano.creato || Date.now(), agg: Date.now() };
  if (!p.dataInizio) p.dataInizio = vecchio?.dataInizio || oggiISO();
  await setMeta('pianoDieta', p);
  return p;
}

export async function eliminaPianoDieta() {
  await setMeta('pianoDieta', null);
}

// ---------- Piano incluso nell'app ----------
export const DIETA_INCLUSA = 'data/dieta.txt';

/** Impronta del testo: se il file incluso cambia, il piano si aggiorna una volta. */
export function impronta(testo) {
  let h = 5381;
  const t = String(testo).replace(/\r\n?/g, '\n').trim();
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * Carica il piano incluso se è nuovo per questo dispositivo.
 * Restituisce true se il piano è stato messo (o aggiornato).
 */
export async function caricaDietaInclusa({ url = DIETA_INCLUSA, forza = false } = {}) {
  let testo;
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) return false;
    testo = await r.text();
  } catch { return false; }
  const id = impronta(testo);
  if (S.meta.dietaInclusa === id && !forza) return false;
  const { piano } = leggiPiano(testo);
  if (!piano) return false;
  await salvaPianoDieta({ ...piano, inclusa: id });
  await setMeta('dietaInclusa', id);
  return true;
}

export function slug(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pasto';
}

/** Lo schema (tipo di giornata) previsto in quel giorno. */
export function schemaDel(piano, iso) {
  if (!piano?.schemi?.length) return null;
  const id = piano.settimana?.[giornoSett(iso)];
  return piano.schemi.find(s => s.id === id) || piano.schemi[0];
}

/** Il piano vale da quel giorno in poi. */
export function pianoAttivoIl(piano, iso) {
  return !!piano && (!piano.dataInizio || iso >= piano.dataInizio);
}

// ---------- Testo del piano ----------
// Formato semplice da scrivere anche sul telefono:
//
//   DIETA: Piano di dicembre
//   ACQUA: 3 L
//   NOTA: indicazione generale
//   == Giorni di allenamento: mar, sab      (facoltativo: tipi di giornata diversi)
//   # Colazione 07:30
//   - 170 g yogurt greco
//   oppure
//   - 2 fette di pane integrale
//   NOTA: indicazione per questo pasto

function leggiAcqua(t) {
  const m = String(t).toLowerCase().replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(ml|l|litri|litro|lt)?/);
  if (!m) return null;
  let v = Number(m[1]);
  const u = m[2];
  if (u === 'ml' || (!u && v > 20)) return Math.round(v);
  return Math.round(v * 1000);
}

function leggiGiorni(t) {
  const out = [];
  for (const parte of String(t).toLowerCase().split(/[,;\s]+/)) {
    const i = GIORNI_CHIAVI.indexOf(parte.slice(0, 3));
    if (i >= 0 && !out.includes(i)) out.push(i);
  }
  return out;
}

export function parseDietaTesto(testo) {
  const avvisi = [];
  const piano = { nome: 'La mia dieta', acquaObiettivoMl: null, note: [], schemi: [], settimana: null };
  const giorniSchema = [];
  let schema = null, pasto = null, opzione = null;

  const nuovoSchema = (nome, giorni) => {
    schema = { id: slug(nome) || 'schema', nome, pasti: [] };
    let n = 2;
    while (piano.schemi.some(s => s.id === schema.id)) schema.id = slug(nome) + '-' + n++;
    piano.schemi.push(schema);
    giorniSchema.push(giorni);
    pasto = null; opzione = null;
  };

  const apriPasto = testa => {
    if (!schema) nuovoSchema('Tutti i giorni', []);
    let nome = testa.trim();
    let ora = null;
    const mo = nome.match(/[\s(·-]*(?:ore\s*)?(\d{1,2})[:.](\d{2})\)?$/i);
    if (mo && Number(mo[1]) < 24 && Number(mo[2]) < 60) {
      ora = `${mo[1].padStart(2, '0')}:${mo[2]}`;
      nome = nome.slice(0, mo.index).trim();
    }
    nome = nome.replace(/[:\s]+$/, '');
    if (nome && nome === nome.toUpperCase()) nome = nome.charAt(0) + nome.slice(1).toLowerCase();
    let id = slug(nome), n = 2;
    while (schema.pasti.some(p => p.id === id)) id = slug(nome) + '-' + n++;
    pasto = { id, nome: nome || 'Pasto', ora, opzioni: [{ voci: [] }], note: '' };
    opzione = pasto.opzioni[0];
    schema.pasti.push(pasto);
  };

  const righe = String(testo || '').replace(/\r/g, '').split('\n');
  for (const grezza of righe) {
    const riga = grezza.trim();
    if (!riga) continue;
    let m;
    if ((m = riga.match(/^(?:dieta|nome)\s*:\s*(.+)$/i))) { piano.nome = m[1].trim(); continue; }
    if ((m = riga.match(/^acqua\s*:\s*(.+)$/i))) {
      const v = leggiAcqua(m[1]);
      if (v && v >= 250 && v <= 10000) piano.acquaObiettivoMl = v; else avvisi.push(`Acqua non letta: "${m[1]}"`);
      continue;
    }
    if ((m = riga.match(/^inizio\s*:\s*(.+)$/i))) {
      const d = parseData(m[1]);
      if (d) piano.dataInizio = d; else avvisi.push(`Data di inizio non letta: "${m[1]}"`);
      continue;
    }
    if ((m = riga.match(/^={2,}\s*(.*?)\s*=*$/))) {
      const [nome, giorni] = m[1].split(':');
      nuovoSchema((nome || '').trim() || `Giornata ${piano.schemi.length + 1}`, giorni ? leggiGiorni(giorni) : []);
      continue;
    }
    if ((m = riga.match(/^#+\s*(.+)$/))) {
      apriPasto(m[1]);
      continue;
    }
    // "Colazione:", "PRANZO (13:00)", "Cena: pesce e verdure" anche senza #
    if (!/^[-•*–—·]/.test(riga) && PAROLE_PASTO.test(riga)) {
      const mm = riga.match(/^(.*?)(?<!\d):(?!\d)\s*(.*)$/);
      apriPasto(mm ? mm[1] : riga);
      if (mm && mm[2]) opzione.voci.push(mm[2]);
      continue;
    }
    if ((m = riga.match(/^(?:nota|note)\s*:\s*(.+)$/i))) {
      if (pasto) pasto.note = (pasto.note ? pasto.note + ' ' : '') + m[1].trim();
      else piano.note.push(m[1].trim());
      continue;
    }
    if (/^(oppure|o in alternativa|in alternativa|alternativa)\s*:?$/i.test(riga)) {
      if (!pasto) { avvisi.push('"oppure" prima di un pasto: ignorato'); continue; }
      opzione = { voci: [] };
      pasto.opzioni.push(opzione);
      continue;
    }
    const voce = riga.replace(/^[-•*–—·]\s*/, '').trim();
    if (!pasto) {
      // testo prima del primo pasto: lo tengo come nota generale
      piano.note.push(voce);
      continue;
    }
    opzione.voci.push(voce);
  }

  // pulizia: niente opzioni vuote
  for (const s of piano.schemi) for (const p of s.pasti) {
    p.opzioni = p.opzioni.filter(o => o.voci.length);
    if (!p.opzioni.length) p.opzioni = [{ voci: [] }];
  }
  const nPasti = piano.schemi.reduce((n, s) => n + s.pasti.length, 0);
  if (!nPasti) return { piano: null, avvisi: ['Nessun pasto trovato: ogni pasto inizia con una riga "# Nome", es. "# Colazione 07:30".', ...avvisi] };

  // giorni della settimana → schema
  if (piano.schemi.length > 1) {
    const sett = Array(7).fill(null);
    piano.schemi.forEach((s, i) => { for (const g of giorniSchema[i]) if (!sett[g]) sett[g] = s.id; });
    const libero = piano.schemi.find((s, i) => !giorniSchema[i].length) || piano.schemi[0];
    const senza = sett.filter(x => !x).length;
    if (senza && !piano.schemi.some((s, i) => !giorniSchema[i].length)) avvisi.push(`${senza} giorni senza tipo di giornata: uso "${libero.nome}"`);
    piano.settimana = sett.map(x => x || libero.id);
  } else {
    piano.settimana = null;
  }
  if (!piano.note.length) delete piano.note;
  return { piano, avvisi };
}

export function dietaInTesto(piano) {
  if (!piano) return '';
  const r = [`DIETA: ${piano.nome || 'La mia dieta'}`];
  if (piano.acquaObiettivoMl) r.push(`ACQUA: ${fmtNum(piano.acquaObiettivoMl / 1000, 2, { trim: true })} L`);
  if (piano.dataInizio) r.push(`INIZIO: ${piano.dataInizio.split('-').reverse().join('/')}`);
  for (const n of piano.note || []) r.push(`NOTA: ${n}`);
  const multi = piano.schemi.length > 1;
  for (const s of piano.schemi) {
    r.push('');
    if (multi) {
      const giorni = (piano.settimana || []).map((id, i) => (id === s.id ? GIORNI_CHIAVI[i] : null)).filter(Boolean);
      r.push(`== ${s.nome}${giorni.length ? ': ' + giorni.join(', ') : ''}`);
    }
    for (const p of s.pasti) {
      r.push(`# ${p.nome}${p.ora ? ' ' + p.ora : ''}`);
      p.opzioni.forEach((o, i) => {
        if (i) r.push('oppure');
        for (const v of o.voci) r.push(`- ${v}`);
      });
      if (p.note) r.push(`NOTA: ${p.note}`);
      if (multi) r.push('');
    }
  }
  return r.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Legge un piano da testo o JSON. Restituisce { piano, avvisi } (piano null se non valido). */
export function leggiPiano(testo) {
  const t = String(testo || '').trim();
  if (t.startsWith('{')) {
    try {
      const o = JSON.parse(t);
      const p = o.dati?.meta ? o.dati.meta.find(m => m.chiave === 'pianoDieta')?.valore : o;
      if (!p || p.formato !== FORMATO_DIETA || !Array.isArray(p.schemi) || !p.schemi.length) {
        return { piano: null, avvisi: ['Questo file non contiene un piano dieta di LifeOS.'] };
      }
      return { piano: p, avvisi: [] };
    } catch {
      return { piano: null, avvisi: ['Il testo sembra JSON ma non è leggibile.'] };
    }
  }
  return parseDietaTesto(t);
}

// ---------- Registro del giorno ----------
export function opzioneLetta(pasto, reg) {
  const i = reg?.o ?? 0;
  return pasto.opzioni[i] ? i : 0;
}

/**
 * Tutto quello che serve per disegnare un giorno.
 * Quando segni un pasto, il giorno tiene una copia dei pasti previsti quel giorno (prev) e
 * dell'obiettivo acqua (ob): così, se poi cambi piano, i giorni passati restano contati
 * sul piano che avevi allora. Oggi segue sempre il piano attuale.
 */
export function giornoDieta(iso) {
  const piano = pianoDieta();
  const reg = giorno(iso)?.dieta || {};
  const passato = iso < oggiISO();
  const schemaOra = pianoAttivoIl(piano, iso) ? schemaDel(piano, iso) : null;
  const foto = passato && Array.isArray(reg.prev) ? reg.prev : null;
  const elenco = foto
    ? foto.map(([id, nome]) => schemaOra?.pasti.find(p => p.id === id) || { id, nome, ora: null, opzioni: [{ voci: [] }], note: '' })
    : (schemaOra?.pasti || []);
  const schema = foto ? (piano?.schemi.find(s => s.id === reg.schema) || schemaOra) : schemaOra;
  const pasti = elenco.map(p => ({ ...p, reg: reg.pasti?.[p.id] || null }));
  // pasti segnati che non sono nell'elenco del giorno (piano cambiato): li mostro lo stesso
  for (const [id, r] of Object.entries(reg.pasti || {})) {
    if (!pasti.some(p => p.id === id)) pasti.push({ id, nome: r.n || id, ora: null, opzioni: [{ voci: [] }], note: '', reg: r, fuoriPiano: true });
  }
  const conta = { ok: 0, mod: 0, no: 0 };
  for (const p of pasti) if (p.reg?.s) conta[p.reg.s]++;
  return {
    piano, schema, pasti, ...conta, tot: elenco.length,
    segnati: conta.ok + conta.mod + conta.no,
    acqua: reg.acqua || 0,
    obiettivo: (passato && reg.ob) || piano?.acquaObiettivoMl || null,
    extra: reg.extra || '',
  };
}

/** Copia del piano del giorno da salvare insieme al registro (solo se manca, o se è oggi). */
function fotoPiano(iso) {
  const reg = giorno(iso)?.dieta || {};
  if (iso < oggiISO() && Array.isArray(reg.prev)) return {};
  const piano = pianoDieta();
  const schema = pianoAttivoIl(piano, iso) ? schemaDel(piano, iso) : null;
  if (!schema) return {};
  return { prev: schema.pasti.map(p => [p.id, p.nome]), schema: schema.id, ob: piano.acquaObiettivoMl || undefined };
}

async function scriviPasto(iso, pasto, valore) {
  await aggiornaGiorno(iso, { dieta: { pasti: { [pasto.id]: valore }, ...fotoPiano(iso) } });
}

/** Fatto / Modificato / Saltato. Lo stesso tasto una seconda volta toglie il segno. */
export async function segnaPasto(iso, pasto, stato) {
  const att = giorno(iso)?.dieta?.pasti?.[pasto.id] || {};
  if (att.s === stato) {
    // tolgo il segno ma tengo l'opzione scelta
    await scriviPasto(iso, pasto, att.o ? { s: null, nota: null } : null);
    return null;
  }
  await scriviPasto(iso, pasto, { s: stato, n: pasto.nome, nota: stato === 'ok' ? null : undefined });
  return stato;
}

export async function notaPasto(iso, pasto, nota) {
  const att = giorno(iso)?.dieta?.pasti?.[pasto.id] || {};
  await scriviPasto(iso, pasto, { s: att.s || 'mod', n: pasto.nome, nota: nota.trim() ? nota.trim() : null });
}

/** Quale alternativa del pasto (A, B…): non segna il pasto come fatto. */
export async function sceglieOpzione(iso, pasto, i) {
  const att = giorno(iso)?.dieta?.pasti?.[pasto.id];
  if (!att && i === 0) return;
  await scriviPasto(iso, pasto, { n: pasto.nome, o: i === 0 ? null : i });
}

export async function aggiungiAcqua(iso, ml) {
  const att = giorno(iso)?.dieta?.acqua || 0;
  const nuovo = Math.max(0, Math.min(15000, att + ml));
  await aggiornaGiorno(iso, { dieta: { acqua: nuovo || null, ...fotoPiano(iso) } });
  return nuovo;
}

export async function impostaAcqua(iso, ml) {
  await aggiornaGiorno(iso, { dieta: { acqua: ml > 0 ? Math.round(ml) : null, ...fotoPiano(iso) } });
}

export async function salvaExtra(iso, testo) {
  await aggiornaGiorno(iso, { dieta: { extra: testo.trim() ? testo.trim() : null } });
}

export const fmtLitri = ml => fmtNum((ml || 0) / 1000, 2, { trim: true }) + ' L';

/** I pasti del piano in quel giorno, anche nel futuro o prima dell'inizio: solo da consultare. */
export function pastiPrevisti(iso) {
  const piano = pianoDieta();
  return (schemaDel(piano, iso)?.pasti || []).map(p => ({ ...p, reg: null }));
}

// ---------- Lista della spesa ----------
// Somma gli alimenti di tutta la settimana del piano (lunedì → domenica, prima opzione di ogni pasto).
const UNITA = {
  g: 'g', gr: 'g', grammi: 'g', kg: 'kg', ml: 'ml', cl: 'cl', l: 'l', litri: 'l', litro: 'l',
  cucchiaino: 'cucchiaini', cucchiaini: 'cucchiaini', cucchiaio: 'cucchiai', cucchiai: 'cucchiai',
  fetta: 'fette', fette: 'fette', pz: 'pz', vasetto: 'vasetti', vasetti: 'vasetti',
};
const SINGOLARE = { cucchiaini: 'cucchiaino', cucchiai: 'cucchiaio', fette: 'fetta', vasetti: 'vasetto' };
const numero = s => Number(String(s).replace(',', '.'));

function leggiQuantita(testo) {
  const p = testo.trim().replace(/^[-•*]\s*/, '');
  let m = p.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*([a-zà-ú]+)?((?:\s+e)?\s*½)?$/i);
  if (m && (!m[3] || UNITA[m[3].toLowerCase()])) {
    return { nome: m[1].trim(), q: numero(m[2]) + (m[4] ? 0.5 : 0), u: m[3] ? UNITA[m[3].toLowerCase()] : 'pz' };
  }
  m = p.match(/^(\d+(?:[.,]\d+)?)\s*([a-zà-ú]+)\s+(?:di\s+)?(.+)$/i);
  if (m && UNITA[m[2].toLowerCase()]) return { nome: m[3].trim(), q: numero(m[1]), u: UNITA[m[2].toLowerCase()] };
  return { nome: p, q: null, u: null };
}

/** "Toast: pancarrè 120 g, sottilette 30 g (nota)" → [{nome: 'pancarrè', q: 120, u: 'g'}, …] */
export function vociSpesa(voce) {
  const t = String(voce).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const i = t.indexOf(':');
  let parti = [t];
  if (i > 0) {
    const sx = t.slice(0, i).trim(), dx = t.slice(i + 1).trim();
    parti = /^\d+(?:[.,]\d+)?(?:\s*(?:e\s*)?½)?$/.test(dx) ? [`${sx} ${dx}`] : dx.split(/,\s*/);
  }
  return parti.map(leggiQuantita).filter(x => x.nome);
}

const chiaveSpesa = nome => nome.toLowerCase().replace(/\s+/g, ' ').trim();

export function listaSpesa(piano = pianoDieta()) {
  if (!piano?.schemi?.length) return [];
  const mappa = new Map();
  for (let g = 0; g < 7; g++) {
    const id = piano.settimana?.[g];
    const schema = piano.schemi.find(s => s.id === id) || piano.schemi[0];
    for (const pasto of schema.pasti) {
      for (const voce of pasto.opzioni[0]?.voci || []) {
        for (const x of vociSpesa(voce)) {
          const k = chiaveSpesa(x.nome);
          if (!mappa.has(k)) mappa.set(k, { chiave: k, nome: x.nome.charAt(0).toUpperCase() + x.nome.slice(1), volte: 0, q: {} });
          const r = mappa.get(k);
          r.volte++;
          if (x.q != null) {
            let { q, u } = x;
            if (u === 'kg') { q *= 1000; u = 'g'; }
            if (u === 'l') { q *= 1000; u = 'ml'; }
            if (u === 'cl') { q *= 10; u = 'ml'; }
            r.q[u] = (r.q[u] || 0) + q;
          }
        }
      }
    }
  }
  return [...mappa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
}

export function fmtQuantita(q) {
  const out = [];
  for (const [u, v] of Object.entries(q)) {
    if (u === 'g') out.push(v >= 1000 ? `${fmtNum(v / 1000, 2, { trim: true })} kg` : `${fmtNum(v, 0)} g`);
    else if (u === 'ml') out.push(v >= 1000 ? `${fmtNum(v / 1000, 2, { trim: true })} L` : `${fmtNum(v, 0)} ml`);
    else if (u === 'pz') out.push(`${fmtNum(v, 1, { trim: true })} pz`);
    else out.push(`${fmtNum(v, 1, { trim: true })} ${v === 1 ? (SINGOLARE[u] || u) : u}`);
  }
  return out.join(' + ');
}

/** Spunte della spesa: 'si' = ce l'ho, 'no' = da comprare. */
export function statoSpesa() {
  return S.meta.spesa || {};
}
export async function segnaSpesa(chiave, valore) {
  const st = { ...statoSpesa() };
  if (st[chiave] === valore) delete st[chiave]; else st[chiave] = valore;
  await setMeta('spesa', st);
}
export async function azzeraSpesa() {
  await setMeta('spesa', {});
}

export function etichettaOpzione(i) { return 'Opzione ' + LETTERE[i]; }

// ---------- Riepilogo di un periodo (per il report) ----------
export function riepilogoDieta(da, a) {
  const piano = pianoDieta();
  const oggi = oggiISO();
  const giorni = intervallo(da, a).filter(d => d <= oggi);
  const r = {
    piano, giorni: 0, giorniConObiettivo: 0, previsti: 0, ok: 0, mod: 0, no: 0, nonSegnati: 0,
    perPasto: new Map(), eventi: [], extra: [],
    acqua: [], acquaOk: 0, obiettivo: piano?.acquaObiettivoMl || null,
  };
  for (const d of giorni) {
    const reg = giorno(d)?.dieta;
    const attivo = pianoAttivoIl(piano, d);
    if (!attivo && !reg) continue;
    const gd = giornoDieta(d);
    if (!gd.tot && !gd.segnati && !gd.acqua) continue;
    r.giorni++;
    r.previsti += gd.tot;
    r.ok += gd.ok; r.mod += gd.mod; r.no += gd.no;
    r.nonSegnati += Math.max(0, gd.tot - gd.segnati);
    for (const p of gd.pasti) {
      const k = p.nome;
      if (!r.perPasto.has(k)) r.perPasto.set(k, { ok: 0, mod: 0, no: 0, tot: 0 });
      const c = r.perPasto.get(k);
      if (!p.fuoriPiano) c.tot++;
      if (p.reg?.s) c[p.reg.s]++;
      if (p.reg?.s === 'mod' || p.reg?.s === 'no') r.eventi.push({ data: d, pasto: p.nome, s: p.reg.s, nota: p.reg.nota || '' });
      else if (p.reg?.s === 'ok' && p.reg.o) r.eventi.push({ data: d, pasto: p.nome, s: 'opz', nota: etichettaOpzione(p.reg.o) });
    }
    if (gd.extra) r.extra.push({ data: d, testo: gd.extra });
    if (gd.obiettivo) {
      r.giorniConObiettivo++;
      r.obMin = Math.min(r.obMin ?? Infinity, gd.obiettivo);
      r.obMax = Math.max(r.obMax ?? 0, gd.obiettivo);
    }
    if (gd.acqua) {
      r.acqua.push(gd.acqua);
      if (gd.obiettivo && gd.acqua >= gd.obiettivo) r.acquaOk++;
    }
  }
  return r;
}

