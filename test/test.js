// Test della logica di LifeOS (si aprono da http://127.0.0.1:8642/test/).
// Non toccano i dati salvati: lavorano solo in memoria.

import { parseSalute, parseData } from '../app/js/parser-salute.js';
import { fmtNum, fmtKg, parseNum, addGiorni, intervallo } from '../app/js/util.js';
import { S } from '../app/js/store.js';
import { settimanaDi, prescrizione, sedutaDef } from '../app/js/scheda.js';
import { suggerimento, e1rm, fmtSerie } from '../app/js/progressione.js';
import { autoregolazione, segnaliDel } from '../app/js/calcoli.js';
import { generaReport, SEZIONI } from '../app/js/report.js';
import { parseDietaTesto, dietaInTesto, leggiPiano, riepilogoDieta, giornoDieta, impronta, vociSpesa, listaSpesa, fmtQuantita } from '../app/js/dieta.js';

const log = document.getElementById('log');
let ok = 0, ko = 0;
function sezione(t) { log.insertAdjacentHTML('beforeend', `<h2>${t}</h2>`); }
function verifica(nome, cond, dettaglio = '') {
  if (cond) ok++; else ko++;
  log.insertAdjacentHTML('beforeend', `<div class="${cond ? 'ok' : 'ko'}">${cond ? '✓' : '✗'} ${nome}${!cond && dettaglio ? ' → ' + String(dettaglio).replace(/</g, '&lt;') : ''}</div>`);
}
const uguale = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const vicino = (a, b, e = 0.01) => a != null && Math.abs(a - b) <= e;

// ---------------- Parser Comando Rapido ----------------
sezione('Parser del Comando Rapido');
const OGGI = '2027-01-10';
const casi = [
  {
    nome: '1. formato standard, punto decimale',
    testo: 'LIFEOS-SALUTE\ndata: 2027-01-05\nsonno: 7.2\nhrv: 55\nfcr: 52\npassi: 9100\nwalking: 40\nspo2:\nresp:',
    data: '2027-01-05', valori: { sonno: 7.2, hrv: 55, fcr: 52, passi: 9100, walking: 40 },
  },
  {
    nome: '2. virgole, maiuscole, spazi, gg/mm/aaaa, sonno in minuti, passi con punto delle migliaia',
    testo: 'LIFEOS-SALUTE\n  DATA :  05/01/2027\nSonno: 432,0\nHRV: 54,7\nFCR:   51\nPassi: 9.100\nWalking: 0\n',
    data: '2027-01-05', valori: { sonno: 7.2, hrv: 54.7, fcr: 51, passi: 9100, walking: 0 },
  },
  {
    nome: '3. sonno in secondi, campi vuoti, data mancante → oggi',
    testo: 'LIFEOS-SALUTE\nsonno: 25920\nhrv:\nfcr: \npassi: 12034\nwalking:',
    data: OGGI, valori: { sonno: 7.2, passi: 12034 },
  },
  {
    nome: '4. tutto su una riga, con unità',
    testo: 'LIFEOS-SALUTE data: 2027-01-06 sonno: 6 h 45 min hrv: 61 ms fcr: 49 bpm passi: 10 230 walking: 35 min spo2: 97 % resp: 14,5',
    data: '2027-01-06', valori: { sonno: 6.75, hrv: 61, fcr: 49, passi: 10230, walking: 35, spo2: 97, resp: 14.5 },
  },
  {
    nome: '5. a capo Windows, sonno h:mm, SpO2 come frazione, anno a 2 cifre',
    testo: 'LIFEOS-SALUTE\r\ndata: 6/1/27\r\nsonno: 7:30\r\nspo2: 0,96\r\n',
    data: '2027-01-06', valori: { sonno: 7.5, spo2: 96 },
  },
  {
    nome: '6. sonno "7 ore, 12 minuti"',
    testo: 'LIFEOS-SALUTE\ndata: 2027-01-07\nsonno: 7 ore, 12 minuti',
    data: '2027-01-07', valori: { sonno: 7.2 },
  },
  {
    nome: '7. sonno in secondi con punto delle migliaia (25.920)',
    testo: 'LIFEOS-SALUTE\nsonno: 25.920',
    data: OGGI, valori: { sonno: 7.2 },
  },
  {
    nome: '8. HRV con tanti decimali, passi con virgola delle migliaia',
    testo: 'LIFEOS-SALUTE\nhrv: 52.333333\npassi: 8,412',
    data: OGGI, valori: { hrv: 52.3, passi: 8412 },
  },
  {
    nome: '9. valori impossibili ignorati (HRV 900, sonno 0)',
    testo: 'LIFEOS-SALUTE\nhrv: 900\nsonno: 0\nfcr: 50',
    data: OGGI, valori: { fcr: 50 }, avvisi: 2,
  },
  {
    nome: '10. data non valida → oggi, con avviso',
    testo: 'LIFEOS-SALUTE\ndata: 2027-02-30\nfcr: 50',
    data: OGGI, valori: { fcr: 50 }, avvisi: 1,
  },
  {
    nome: '11. chiavi alternative (fc riposo, walking pad, steps)',
    testo: 'LifeOS Salute\nFC riposo: 53\nWalking pad: 1 h\nsteps: 7000',
    data: OGGI, valori: { fcr: 53, walking: 60, passi: 7000 },
  },
];
for (const c of casi) {
  const r = parseSalute(c.testo, OGGI);
  const okData = r.data === c.data;
  const chiavi = Object.keys(c.valori);
  const okVal = chiavi.every(k => vicino(r.valori[k], c.valori[k], 0.011)) && Object.keys(r.valori).length === chiavi.length;
  const okAvv = c.avvisi == null || r.avvisi.length === c.avvisi;
  verifica(c.nome, r.riconosciuto && okData && okVal && okAvv, JSON.stringify(r));
}
verifica('12. testo qualsiasi non riconosciuto', parseSalute('ciao, come va?', OGGI).riconosciuto === false);
verifica('13. parseData "5 gennaio 2027"', parseData('5 gennaio 2027') === '2027-01-05');

// ---------------- Formati ----------------
sezione('Numeri e date in italiano');
verifica('9100 → "9.100"', fmtNum(9100, 0, { migliaia: true }) === '9.100');
verifica('−0,5 con segno meno vero', fmtNum(-0.5, 1) === '−0,5');
verifica('+2 con segno', fmtNum(2, 0, { segno: true }) === '+2');
verifica('82,5 kg / 80 kg', fmtKg(82.5) === '82,5' && fmtKg(80) === '80');
verifica('"89,6" → 89.6', parseNum('89,6') === 89.6 && parseNum(' 89.6 ') === 89.6 && parseNum('') === null);
verifica('intervallo di date', uguale(intervallo('2027-02-27', '2027-03-02'), ['2027-02-27', '2027-02-28', '2027-03-01', '2027-03-02']));

// ---------------- Scheda ----------------
sezione('Scheda');
const sch = await (await fetch('../app/data/scheda-2027-a.json')).json();
verifica('sett. 1 = 05/01 e 09/01', settimanaDi(sch, '2027-01-05') === 1 && settimanaDi(sch, '2027-01-09') === 1);
verifica('sett. 2 = 12/01, sett. 8 = 27/02, 01/03 = oltre', settimanaDi(sch, '2027-01-12') === 2 && settimanaDi(sch, '2027-02-27') === 8 && settimanaDi(sch, '2027-03-01') === 9);
verifica('prima dell\'inizio → < 1', settimanaDi(sch, '2026-12-15') < 1);
const totali = id => sch.settimane.map(s => sedutaDef(sch, id).esercizi.reduce((a, e) => a + prescrizione(e, s.n).serie, 0));
verifica('serie totali A (F2 diviso in curl + french) = 24·36·38·38·38·38·38·22', uguale(totali('A'), [24, 36, 38, 38, 38, 38, 38, 22]), totali('A'));
verifica('serie totali B = 26·37·38·38·38·38·38·23', uguale(totali('B'), [26, 37, 38, 38, 38, 38, 38, 23]), totali('B'));
const C1 = sedutaDef(sch, 'A').esercizi.find(e => e.cod === 'C1');
verifica('panca sett. 3: 4 serie, RIR 2-3 (min 2)', prescrizione(C1, 3).serie === 4 && prescrizione(C1, 3).rir === '2-3' && prescrizione(C1, 3).rirMin === 2);
const D = sedutaDef(sch, 'A').esercizi.find(e => e.cod === 'D');
verifica('trap bar sett. 3: RIR 3 (corretto)', prescrizione(D, 3).rir === '3');
verifica('riduzione −1/3: 4 → 3, 3 → 2, 2 → 1', prescrizione(C1, 4, 'tutto').serie === 3 && prescrizione(D, 4, 'tutto').serie === 2 && prescrizione(C1, 1, 'tutto').serie === 1);
const Bsq = sedutaDef(sch, 'B').esercizi.find(e => e.cod === 'C');
const Bpi = sedutaDef(sch, 'B').esercizi.find(e => e.cod === 'D');
verifica('riduzione solo gambe: squat 4 → 3, panca inclinata resta 3', prescrizione(Bsq, 4, 'gambe').serie === 3 && prescrizione(Bpi, 4, 'gambe').serie === 3);

// ---------------- Progressione ----------------
sezione('Doppia progressione');
S.schede = [sch];
S.meta = { impostazioni: {} };
const varPanca = C1.varianti[0];
function sedutaFinta(data, settimana, cod, varId, serie, extra = {}) {
  return {
    id: 'f-' + data + cod, schedaId: sch.id, settimana, seduta: 'A', data, inizio: new Date(data + 'T19:00:00').getTime(), stato: 'chiusa',
    esercizi: { [cod]: { varId, serie: serie.map(([kg, rip]) => ({ kg, rip, ok: true })), previste: serie.length, ...extra } },
  };
}
const ora = { id: 'x', data: '2027-02-02', inizio: new Date('2027-02-02T19:00:00').getTime() };
S.sedute = [sedutaFinta('2027-01-26', 4, 'C1', varPanca.id, [[80, 6], [80, 6], [80, 6], [80, 6]], { ripMax: 6, rirMin: 2, rirReale: 2 })];
let s = suggerimento({ scheda: sch, slot: C1, v: varPanca, settimana: 5, corrente: ora, inc: 2.5 });
verifica('tutte a 6 con RIR 2 → +2,5 kg (82,5)', s.tipo === 'su' && s.base[0].kg === 82.5, JSON.stringify(s));
S.sedute = [sedutaFinta('2027-01-26', 4, 'C1', varPanca.id, [[80, 6], [80, 6], [80, 6], [80, 5]], { ripMax: 6, rirMin: 2 })];
s = suggerimento({ scheda: sch, slot: C1, v: varPanca, settimana: 5, corrente: ora, inc: 2.5 });
verifica('una serie a 5 → stesso carico', s.tipo === 'uguale' && s.base[0].kg === 80, JSON.stringify(s));
S.sedute = [sedutaFinta('2027-01-26', 4, 'C1', varPanca.id, [[80, 6], [80, 6], [80, 6], [80, 6]], { ripMax: 6, rirMin: 2, rirReale: 1 })];
s = suggerimento({ scheda: sch, slot: C1, v: varPanca, settimana: 5, corrente: ora, inc: 2.5 });
verifica('tutte a 6 ma RIR reale 1 < 2 → ripeti', s.tipo === 'uguale' && /RIR reale 1/.test(s.testo), JSON.stringify(s));
S.sedute = [sedutaFinta('2027-01-05', 1, 'C1', varPanca.id, [[60, 6], [60, 6]], { ripMax: 6, rirMin: 4 })];
s = suggerimento({ scheda: sch, slot: C1, v: varPanca, settimana: 1, corrente: ora, inc: 2.5 });
verifica('settimana 1 → "trova i carichi"', s.tipo === 'info' && /Trova i carichi/.test(s.testo));
S.sedute = [
  sedutaFinta('2027-02-16', 7, 'C1', varPanca.id, [[85, 6], [85, 6], [85, 5], [85, 5]], { ripMax: 6, rirMin: 2 }),
];
s = suggerimento({ scheda: sch, slot: C1, v: varPanca, settimana: 8, corrente: { id: 'y', data: '2027-02-23', inizio: Date.now() }, inc: 2.5 });
verifica('settimana 8 → carichi della settimana 7', s.tipo === 'scarico' && s.base[0].kg === 85, JSON.stringify(s));
const A1 = sedutaDef(sch, 'A').esercizi.find(e => e.cod === 'A1');
s = suggerimento({ scheda: sch, slot: A1, v: A1.varianti[0], settimana: 5, corrente: ora, inc: 1 });
verifica('pliometria → niente progressione', s.tipo === 'info' && /qualità/.test(s.testo));
const B1 = sedutaDef(sch, 'A').esercizi.find(e => e.cod === 'B1');
S.sedute = [sedutaFinta('2027-01-26', 4, 'B1', B1.varianti[0].id, [[20, 8], [20, 8], [20, 8]], { ripMax: 8, rirMin: 3 })];
s = suggerimento({ scheda: sch, slot: B1, v: B1.varianti[0], settimana: 5, corrente: ora, inc: 2.5 });
verifica('ripetizioni fisse senza RIR reale → chiede il RIR', s.tipo === 'info' && /RIR reale/.test(s.testo));
S.sedute[0].esercizi.B1.rirReale = 3;
s = suggerimento({ scheda: sch, slot: B1, v: B1.varianti[0], settimana: 5, corrente: ora, inc: 2.5 });
verifica('ripetizioni fisse con RIR reale 3 → sale', s.tipo === 'su' && s.base[0].kg === 22.5);
const C2 = sedutaDef(sch, 'A').esercizi.find(e => e.cod === 'C2');
S.sedute = [sedutaFinta('2027-01-26', 4, 'C2', 'trazioni', [[0, 6], [0, 6], [0, 6], [0, 6]], { ripMax: 6, rirMin: 2 })];
s = suggerimento({ scheda: sch, slot: C2, v: C2.varianti[0], settimana: 5, corrente: ora, inc: 2.5 });
verifica('trazioni a corpo libero al massimo → zavorra +2,5', s.tipo === 'su' && s.base[0].kg === 2.5 && /zavorra/.test(s.testo));
verifica('1RM Epley 100×5 = 116,7', vicino(e1rm(100, 5), 116.67, 0.01));
verifica('formato serie', fmtSerie(varPanca, [{ kg: 80, rip: 6 }, { kg: 82.5, rip: 5 }]) === '80×6, 82,5×5' && fmtSerie(C2.varianti[0], [{ kg: 0, rip: 8 }, { kg: 5, rip: 6 }]) === '8, +5×6');

// ---------------- Autoregolazione ----------------
sezione('Autoregolazione');
function riempi(fine, nNormali, nBassi) {
  S.giorni = new Map();
  const tot = nNormali + nBassi;
  for (let i = 0; i < tot; i++) {
    const d = addGiorni(fine, -(tot - 1 - i));
    const basso = i >= nNormali;
    S.giorni.set(d, { data: d,
      salute: { sonno: basso ? 6.0 : 7.5, hrv: basso ? 45 : 58 + (i % 5), fcr: basso ? 56 : 50 + (i % 2) },
      checkin: { energia: basso ? 2 : 4 } });
  }
}
S.sedute = [];
const FINE = '2027-02-10';
riempi(FINE, 5, 0);
verifica('meno di 7 giorni di dati → nessun segnale', segnaliDel(FINE).sufficienti === false && autoregolazione(FINE).avviso === null);
riempi(FINE, 30, 0);
verifica('dati normali → 0 segnali', autoregolazione(FINE).attivi.length === 0);
riempi(FINE, 30, 4);
let ar = autoregolazione(FINE);
verifica('4 giorni brutti → sonno, cuore, energia → "togli un terzo"', ar.attivi.length === 3 && ar.avviso === 'riduci', JSON.stringify(ar.attivi.map(a => a.id)));
riempi(FINE, 30, 11);
ar = autoregolazione(FINE);
verifica('11 giorni brutti → "anticipa lo scarico"', ar.avviso === 'scarico', JSON.stringify(ar));
// carichi in calo per 2 sedute di fila
riempi(FINE, 30, 0);
const Bsq2 = Bsq.varianti[0].id;
const sed = (data, sett, idS, cod, varId, kg) => ({ id: 's' + data, schedaId: sch.id, settimana: sett, seduta: idS, data, inizio: new Date(data + 'T19:00:00').getTime(), stato: 'chiusa', esercizi: { [cod]: { varId, serie: [{ kg, rip: 6, ok: true }], previste: 1 } } });
S.sedute = [
  sed('2027-01-26', 4, 'A', 'C1', varPanca.id, 80), sed('2027-01-30', 4, 'B', 'C', Bsq2, 100),
  sed('2027-02-02', 5, 'A', 'C1', varPanca.id, 75), sed('2027-02-06', 5, 'B', 'C', Bsq2, 95),
];
ar = autoregolazione(FINE);
verifica('carichi in calo in 2 sedute di fila → segnale carichi', ar.attivi.some(a => a.id === 'carichi'), JSON.stringify(ar.attivi));
S.sedute[3].esercizi.C.serie[0].kg = 105;
verifica('se l\'ultima sale → niente segnale carichi', !autoregolazione(FINE).attivi.some(a => a.id === 'carichi'));

// ---------------- Report ----------------
sezione('Report');
riempi(FINE, 30, 4);
for (const [d] of S.giorni) S.giorni.get(d).peso = 90 - (S.giorni.size - [...S.giorni.keys()].indexOf(d)) * -0.01;
S.circonferenze = [{ data: '2027-01-27', vita: 85, braccio: 38.5 }, { data: '2027-02-08', vita: 84, braccio: 38.5 }];
const testo = generaReport({ da: addGiorni(FINE, -6), a: FINE, sezioni: SEZIONI.map(x => x.id) });
verifica('intestazione', testo.startsWith('LIFEOS REPORT · 04/02–10/02/2027 (7 giorni)'), testo.split('\n')[0]);
for (const t of ['ALLENAMENTI', 'CORPO', 'SALUTE', 'CHECK-IN', 'SEGNALI DI AUTOREGOLAZIONE', 'DATI GIORNALIERI']) verifica('contiene ' + t, testo.includes(t));
verifica('niente "undefined" o "NaN"', !/undefined|NaN/.test(testo));
verifica('circonferenze con variazione', testo.includes('vita 84,0 (−1,0)') && testo.includes('braccio 38,5 (0)'));
verifica('segnali 3/4', testo.includes('SEGNALI DI AUTOREGOLAZIONE: 3/4'));
log.insertAdjacentHTML('beforeend', `<pre>${testo.replace(/</g, '&lt;')}</pre>`);

// ---------------- Dieta ----------------
sezione('Dieta');
const testoDieta = `DIETA: Prova
ACQUA: 2,5 L
# Colazione 07:30
- yogurt
- avena
oppure
- pane
# Pranzo (13:00)
- pasta
NOTA: olio a crudo
Cena: pesce e verdure
`;
const pd = parseDietaTesto(testoDieta).piano;
verifica('nome e acqua 2,5 L → 2500 ml', pd?.nome === 'Prova' && pd.acquaObiettivoMl === 2500, JSON.stringify(pd));
verifica('3 pasti con ora', pd.schemi[0].pasti.map(p => p.nome + '|' + p.ora).join(',') === 'Colazione|07:30,Pranzo|13:00,Cena|null', pd.schemi[0].pasti.map(p => p.nome + '|' + p.ora).join(','));
verifica('"oppure" crea l\'alternativa', pd.schemi[0].pasti[0].opzioni.length === 2 && pd.schemi[0].pasti[0].opzioni[1].voci[0] === 'pane');
verifica('NOTA sotto il pasto', pd.schemi[0].pasti[1].note === 'olio a crudo');
verifica('"Cena: pesce e verdure" senza # → pasto con voce', pd.schemi[0].pasti[2].opzioni[0].voci[0] === 'pesce e verdure');
const pd2 = parseDietaTesto(dietaInTesto(pd)).piano;
verifica('testo → piano → testo: stesso piano', JSON.stringify(pd2.schemi) === JSON.stringify(pd.schemi) && pd2.acquaObiettivoMl === 2500);
const multi = parseDietaTesto('== Allenamento: mar, sab\n# Colazione\n- a\n# Post allenamento\n- b\n== Altri giorni\n# Colazione\n- c').piano;
verifica('2 tipi di giornata: mar e sab → Allenamento', multi?.schemi.length === 2 && multi.settimana[1] === 'allenamento' && multi.settimana[5] === 'allenamento' && multi.settimana[0] === 'altri-giorni', JSON.stringify(multi?.settimana));
verifica('MAIUSCOLO e ora "ore 10.30"', parseDietaTesto('SPUNTINO ore 10.30\n- frutta').piano?.schemi[0].pasti[0].nome === 'Spuntino' && parseDietaTesto('SPUNTINO ore 10.30\n- frutta').piano.schemi[0].pasti[0].ora === '10:30');
verifica('testo senza pasti → errore chiaro', parseDietaTesto('ciao').piano === null && /# Nome/.test(parseDietaTesto('ciao').avvisi[0]));
verifica('piano in JSON accettato', leggiPiano(JSON.stringify({ ...pd, formato: 'lifeos-dieta' })).piano?.nome === 'Prova');

S.meta = { impostazioni: {}, pianoDieta: { ...pd, formato: 'lifeos-dieta', dataInizio: '2026-12-01' } };
S.giorni = new Map([
  ['2026-12-01', { data: '2026-12-01', dieta: { pasti: { colazione: { s: 'ok', n: 'Colazione' }, pranzo: { s: 'mod', n: 'Pranzo', nota: 'pizza' }, cena: { s: 'no', n: 'Cena' } }, tot: 3, acqua: 2500 } }],
  ['2026-12-02', { data: '2026-12-02', dieta: { pasti: { colazione: { s: 'ok', n: 'Colazione', o: 1 } }, tot: 3, acqua: 1500, extra: '2 birre' } }],
]);
S.sedute = [];
S.circonferenze = [];
const rd = riepilogoDieta('2026-12-01', '2026-12-02');
verifica('report: singolare "1 modificato · 1 saltato"', generaReport({ da: '2026-12-01', a: '2026-12-02', sezioni: ['riepilogo'] }).includes('1 modificato · 1 saltato · 2 non segnati · fuori piano 1 giorno'));
verifica('riepilogo: 2 fatti, 1 modificato, 1 saltato, 2 non segnati su 6', rd.giorni === 2 && rd.previsti === 6 && rd.ok === 2 && rd.mod === 1 && rd.no === 1 && rd.nonSegnati === 2, JSON.stringify({ ...rd, perPasto: [...rd.perPasto] }));
verifica('acqua: obiettivo raggiunto 1 giorno su 2', rd.acqua.length === 2 && rd.acquaOk === 1);
verifica('giorno: opzione B segnata', giornoDieta('2026-12-02').pasti[0].reg.o === 1);
const rep = generaReport({ da: '2026-12-01', a: '2026-12-02', sezioni: SEZIONI.map(s => s.id) });
verifica('report: pasti 2/6 (33%)', rep.includes('Pasti: 2/6 come da piano (33%)'), rep);
verifica('report: modifica con nota', rep.includes('Pranzo modificato: "pizza"') && rep.includes('Cena saltato'));
verifica('report: fuori piano e acqua', rep.includes('"2 birre"') && rep.includes('Acqua: media 2 L/giorno') && rep.includes('obiettivo 2,5 L raggiunto 1/2 giorni'));
verifica('report: riepilogo in cima e niente undefined/NaN', rep.indexOf('RIEPILOGO') < rep.indexOf('ALLENAMENTI') && !/undefined|NaN/.test(rep));
// piano cambiato dopo: il giorno passato resta contato sul piano che aveva (copia "prev")
S.giorni.set('2026-12-03', { data: '2026-12-03', dieta: {
  pasti: { colazione: { s: 'ok', n: 'Colazione' }, spuntino: { s: 'ok', n: 'Spuntino' }, merenda: { s: 'no', n: 'Merenda' } },
  prev: [['colazione', 'Colazione'], ['spuntino', 'Spuntino'], ['pranzo', 'Pranzo'], ['merenda', 'Merenda'], ['cena', 'Cena']], ob: 3000, acqua: 2800 } });
const g3 = giornoDieta('2026-12-03');
verifica('piano cambiato: il giorno passato tiene i suoi 5 pasti e l\'obiettivo acqua di allora', g3.tot === 5 && g3.ok === 2 && g3.no === 1 && !g3.pasti.some(p => p.fuoriPiano) && g3.obiettivo === 3000, JSON.stringify({ tot: g3.tot, ob: g3.obiettivo }));
const rd3 = riepilogoDieta('2026-12-01', '2026-12-03');
verifica('piano cambiato: mai più fatti che previsti', rd3.previsti === 11 && rd3.ok + rd3.mod <= rd3.previsti && rd3.acquaOk === 1, JSON.stringify({ previsti: rd3.previsti, ok: rd3.ok, acquaOk: rd3.acquaOk }));
S.giorni.delete('2026-12-03');
const repSett = generaReport({ da: '2026-11-30', a: '2026-12-06', sezioni: ['riepilogo'] });
verifica('settimana lun–dom → "REPORT SETTIMANALE"', repSett.startsWith('LIFEOS REPORT SETTIMANALE · Lun 30/11 – Dom 06/12/2026'), repSett.split('\n')[0]);

sezione('Dieta inclusa nell\'app');
const testoIncl = await (await fetch('../app/data/dieta.txt', { cache: 'no-cache' })).text();
const incl = leggiPiano(testoIncl);
verifica('data/dieta.txt si legge senza avvisi', !!incl.piano && incl.avvisi.length === 0, incl.avvisi.join(' · '));
verifica('7 giorni, ognuno col suo tipo di giornata', incl.piano?.schemi.length === 7 && incl.piano.settimana.every((id, i) => id === incl.piano.schemi[i].id), JSON.stringify(incl.piano?.settimana));
verifica('acqua 3,5 L, lunedì 5 pasti, domenica 3', incl.piano?.acquaObiettivoMl === 3500 && incl.piano.schemi[0].pasti.length === 5 && incl.piano.schemi[6].pasti.length === 3);
verifica('impronta: uguale con a capo Windows, diversa se cambia il testo', impronta(testoIncl) === impronta(testoIncl.replace(/\n/g, '\r\n')) && impronta(testoIncl) !== impronta(testoIncl + 'x'));

sezione('Lista della spesa');
const vToast = vociSpesa('Toast: pancarrè 120 g, sottilette light 30 g, prosciutto cotto 60 g');
verifica('"Toast: a 120 g, b 30 g, c 60 g" → 3 alimenti', vToast.length === 3 && vToast[0].nome === 'pancarrè' && vToast[0].q === 120 && vToast[0].u === 'g' && vToast[2].nome === 'prosciutto cotto', JSON.stringify(vToast));
const vUovo = vociSpesa('Uovo sodo: 1');
verifica('"Uovo sodo: 1" → 1 pz', vUovo.length === 1 && vUovo[0].nome === 'Uovo sodo' && vUovo[0].q === 1 && vUovo[0].u === 'pz', JSON.stringify(vUovo));
const vOlio = vociSpesa('Olio extra vergine di oliva 14 cucchiaini e ½');
verifica('"14 cucchiaini e ½" → 14,5 cucchiaini', vOlio[0].q === 14.5 && vOlio[0].u === 'cucchiaini', JSON.stringify(vOlio));
const vRiso = vociSpesa('Riso in bianco 40 g (in alternativa pane integrale 60 g)');
verifica('la parentesi non entra nella spesa', vRiso.length === 1 && vRiso[0].nome === 'Riso in bianco' && vRiso[0].q === 40, JSON.stringify(vRiso));
verifica('quantità davanti: "170 g yogurt greco"', vociSpesa('170 g yogurt greco')[0].nome === 'yogurt greco' && vociSpesa('170 g yogurt greco')[0].q === 170);
const spesa = listaSpesa(incl.piano);
const trova = n => spesa.find(x => x.chiave === n);
verifica('banane: 6 volte, 900 g a settimana', trova('banane')?.volte === 6 && trova('banane')?.q.g === 900, JSON.stringify(trova('banane')));
verifica('olio: 51,5 cucchiaini (5+7+7+6+6+6+14½)', trova('olio extra vergine di oliva')?.q.cucchiaini === 51.5, JSON.stringify(trova('olio extra vergine di oliva')));
verifica('pasta di semola 150 g (pasta al pomodoro + pasta e ceci), pancarrè 360 g', trova('pasta di semola')?.q.g === 150 && trova('pancarrè')?.q.g === 360);
verifica('quantità scritte bene: 900 g · 1,5 kg · 1 cucchiaino · 2 L', fmtQuantita({ g: 900 }) === '900 g' && fmtQuantita({ g: 1500 }) === '1,5 kg' && fmtQuantita({ cucchiaini: 1 }) === '1 cucchiaino' && fmtQuantita({ ml: 2000 }) === '2 L', [fmtQuantita({ g: 1500 }), fmtQuantita({ cucchiaini: 1 }), fmtQuantita({ ml: 2000 })].join(' | '));
log.insertAdjacentHTML('beforeend', `<pre>${rep.replace(/</g, '&lt;')}</pre>`);

document.getElementById('esito').innerHTML = `<b class="${ko ? 'ko' : 'ok'}">${ok} superati, ${ko} falliti</b>`;
