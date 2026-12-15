// Lettura del testo generato dal Comando Rapido "LifeOS Salute".
//
// Formato atteso (una riga per valore, valori mancanti lasciati vuoti):
//   LIFEOS-SALUTE
//   data: 2027-01-05
//   sonno: 7.2
//   hrv: 55
//   fcr: 52
//   passi: 9100
//   walking: 40
//   spo2:
//   resp:
//
// Il parser è tollerante: virgola o punto, spazi, maiuscole, unità (h, min, s, ms, bpm),
// date aaaa-mm-gg o gg/mm/aaaa, testo tutto su una riga.

import { isoDa, oggiISO, isoValida } from './util.js';

const ALIAS = {
  data: ['data', 'date', 'giorno', 'day'],
  sonno: ['sonno', 'sleep', 'ore di sonno', 'ore sonno', 'dormito'],
  hrv: ['hrv', 'hrv sdnn', 'sdnn', 'variabilita', 'variabilita frequenza cardiaca'],
  fcr: ['fcr', 'fc riposo', 'fc a riposo', 'frequenza a riposo', 'frequenza cardiaca a riposo', 'rhr', 'resting hr', 'resting heart rate', 'fc'],
  passi: ['passi', 'steps', 'step'],
  walking: ['walking', 'walking pad', 'walkingpad', 'wp', 'tapis roulant', 'tapis'],
  spo2: ['spo2', 'sp02', 'ossigeno', 'saturazione', 'ossigeno nel sangue'],
  resp: ['resp', 'respirazione', 'frequenza respiratoria', 'respiratory rate'],
};

// Intervalli plausibili (valori fuori → scartati con un avviso)
const LIMITI = {
  sonno: [0.5, 20], // 0 = nessun dato (orologio non indossato): non lo salvo
  hrv: [5, 250],
  fcr: [25, 130],
  passi: [0, 100000],
  walking: [0, 600],
  spo2: [70, 100],
  resp: [5, 40],
};
const DECIMALI = { sonno: 2, hrv: 1, fcr: 1, passi: 0, walking: 0, spo2: 1, resp: 1 };

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

function normalizza(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

// Mappa alias → chiave, alias più lunghi prima (così "fc riposo" vince su "fc")
const TUTTI_ALIAS = Object.entries(ALIAS)
  .flatMap(([k, as]) => as.map(a => [a, k]))
  .sort((a, b) => b[0].length - a[0].length);
const RE_CHIAVE = new RegExp(
  '(^|[^a-z0-9])(' + TUTTI_ALIAS.map(([a]) => a.replace(/ /g, '\\s+')).join('|') + ')\\s*[:=]', 'g');

function chiaveDa(alias) {
  const a = normalizza(alias);
  const t = TUTTI_ALIAS.find(([x]) => x === a);
  return t ? t[1] : null;
}

/** Divide il testo in coppie [alias, valore], anche se è tutto su una riga. */
function coppie(testo) {
  const out = [];
  for (const grezza of testo.replace(/\r/g, '\n').replace(/;/g, '\n').split('\n')) {
    const riga = normalizza(grezza);
    if (!riga) continue;
    const pos = [];
    RE_CHIAVE.lastIndex = 0;
    let m;
    while ((m = RE_CHIAVE.exec(riga))) {
      pos.push({ inizio: m.index + m[1].length, alias: m[2], fineChiave: m.index + m[0].length });
    }
    if (!pos.length) { out.push([null, riga]); continue; }
    pos.forEach((p, i) => {
      const fine = i + 1 < pos.length ? pos[i + 1].inizio : riga.length;
      out.push([p.alias, riga.slice(p.fineChiave, fine).trim()]);
    });
  }
  return out;
}

// ---------- Numeri ----------
/**
 * Possibili letture di un numero scritto in modo ambiguo.
 * "9.100" → [9.1, 9100]; "7,2" → [7.2]; "1.234,5" → [1234.5]
 */
function lettureNumero(tok) {
  const t = tok.replace(/[’']/g, "'").trim();
  if (/^\d+$/.test(t)) return [Number(t)];
  if (/^\d{1,3}( \d{3})+$/.test(t) || /^\d{1,3}('\d{3})+$/.test(t)) return [Number(t.replace(/[ ']/g, ''))];
  const punti = (t.match(/\./g) || []).length;
  const virgole = (t.match(/,/g) || []).length;
  if (punti && virgole) {
    const dec = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ',';
    const mil = dec === '.' ? ',' : '.';
    return [Number(t.split(mil).join('').replace(dec, '.'))];
  }
  const sep = punti ? '.' : ',';
  const n = punti || virgole;
  if (n > 1) return [Number(t.split(sep).join(''))]; // 1.234.567
  const [int, frac] = t.split(sep);
  const decimale = Number(`${int}.${frac}`);
  if (frac.length === 3) return [decimale, Number(int + frac)];
  return [decimale];
}

const RE_NUM = /\d{1,3}(?:[ '’]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)*/;

function primoNumero(s) {
  const m = s.match(RE_NUM);
  return m ? { tok: m[0], resto: s.slice(m.index + m[0].length) } : null;
}

function inLimiti(k, v) {
  const [a, b] = LIMITI[k];
  return v >= a && v <= b;
}

/** Sonno → ore. Gestisce h/min/s, "7:12", "7 h 12 min", e numeri senza unità. */
function sonnoInOre(s) {
  let m = s.match(/(\d+)\s*:\s*(\d{1,2})(?:\s*:\s*(\d{1,2}))?/);
  if (m) return Number(m[1]) + Number(m[2]) / 60 + (m[3] ? Number(m[3]) / 3600 : 0);
  m = s.match(/(\d+(?:[.,]\d+)?)\s*(?:h|ore|ora|hr|hrs)\b[\s,]*(?:e\s+)?(?:(\d+)\s*(?:m|min|minuti|minuto)?\b)?/);
  if (m) return Number(m[1].replace(',', '.')) + (m[2] ? Number(m[2]) / 60 : 0);
  const p = primoNumero(s);
  if (!p) return null;
  const unita = p.resto.trim();
  const letture = lettureNumero(p.tok);
  const converti = v => {
    if (/^(min|minuti|m)\b/.test(unita)) return v / 60;
    if (/^(s|sec|secondi)\b/.test(unita)) return v / 3600;
    if (v > 1440) return v / 3600; // secondi
    if (v > 24) return v / 60;     // minuti
    return v;                      // ore
  };
  const ore = letture.map(converti);
  // tra le letture possibili preferisci una durata di sonno plausibile (2-14 h)
  return ore.find(h => h >= 2 && h <= 14) ?? ore[0];
}

function numeroCampo(k, s) {
  if (k === 'sonno') return sonnoInOre(s);
  if (k === 'walking') {
    const m = s.match(/(\d+)\s*:\s*(\d{1,2})/);
    if (m) return Number(m[1]) * 60 + Number(m[2]); // h:mm → minuti
  }
  const p = primoNumero(s);
  if (!p) return null;
  let letture = lettureNumero(p.tok);
  const unita = p.resto.trim();
  if (k === 'walking' && /^(h|ore|ora)\b/.test(unita)) letture = letture.map(v => v * 60);
  if (k === 'spo2') letture = letture.map(v => (v <= 1 ? v * 100 : v));
  if (k === 'passi') letture = [...letture].sort((a, b) => b - a); // "9.100" passi = 9100
  return letture.find(v => inLimiti(k, v)) ?? letture[0];
}

// ---------- Date ----------
export function parseData(s, oggi = oggiISO()) {
  const t = normalizza(s);
  let m = t.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  let y, mo, d;
  if (m) { [y, mo, d] = [m[1], m[2], m[3]].map(Number); }
  else if ((m = t.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) {
    [d, mo, y] = [m[1], m[2], m[3]].map(Number);
    if (y < 100) y += 2000;
  } else if ((m = t.match(/(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})/))) {
    const i = MESI.indexOf(m[2].slice(0, 3));
    if (i < 0) return null;
    [d, mo, y] = [Number(m[1]), i + 1, Number(m[3])];
  } else if (/^(oggi|today)$/.test(t)) {
    return oggi;
  } else return null;
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isoValida(iso) ? iso : null;
}

/**
 * Legge il testo. Restituisce:
 * { riconosciuto, data, dataDalTesto, valori: {sonno, hrv, ...}, avvisi: [] }
 */
export function parseSalute(testo, oggi = oggiISO()) {
  const res = { riconosciuto: false, data: oggi, dataDalTesto: false, valori: {}, avvisi: [] };
  if (!testo || !testo.trim()) { res.avvisi.push('Testo vuoto.'); return res; }
  const intestazione = /lifeos[\s-]*salute/i.test(testo);

  for (const [alias, valore] of coppie(testo)) {
    if (!alias) continue;
    const k = chiaveDa(alias);
    if (!k) continue;
    res.riconosciuto = true;
    if (!valore) continue; // valore lasciato vuoto: non sovrascrive niente
    if (k === 'data') {
      const iso = parseData(valore, oggi);
      if (iso) { res.data = iso; res.dataDalTesto = true; }
      else res.avvisi.push(`Data non riconosciuta ("${valore}"): uso oggi.`);
      continue;
    }
    const v = numeroCampo(k, valore);
    if (v == null || !isFinite(v)) { res.avvisi.push(`${k}: valore non riconosciuto ("${valore}").`); continue; }
    if (!inLimiti(k, v)) { res.avvisi.push(`${k}: ${v} fuori dall'intervallo plausibile, ignorato.`); continue; }
    const f = 10 ** DECIMALI[k];
    res.valori[k] = Math.round(v * f) / f;
  }
  if (!res.riconosciuto && intestazione) res.riconosciuto = true;
  if (!res.riconosciuto) res.avvisi.push('Non sembra il testo del Comando Rapido LifeOS.');
  else if (!Object.keys(res.valori).length) res.avvisi.push('Nessun valore da salvare.');
  return res;
}

export { isoDa };
