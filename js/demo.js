// Dati demo: finiscono SOLO nel database "lifeos-demo", mai in quello reale.
// Si attivano dalle impostazioni e si cancellano con un tocco.

import { S, schedaAttiva, impostazioni, salvaImpostazioni, aggiornaGiorno, salvaSeduta, salvaCirconferenze } from './store.js';
import { oggiISO, addGiorni, lunediDi, intervallo, uid, arrotonda } from './util.js';
import { settimanaDi, attivitaPrevista, sedutaDef, prescrizione, durata } from './scheda.js';
import { parseDietaTesto, salvaPianoDieta, pianoDieta } from './dieta.js';
import * as db from './db.js';

// Piano dieta di esempio (solo per la demo)
const DIETA_DEMO = `DIETA: Piano di esempio
ACQUA: 3 L
# Colazione 07:30
- 170 g yogurt greco
- 40 g fiocchi d'avena
- 1 frutto
oppure
- 2 fette di pane integrale
- 30 g bresaola
# Spuntino 10:30
- 25 g frutta secca
# Pranzo 13:00
- 90 g pasta o riso
- 150 g petto di pollo
- verdure
# Merenda 17:00
- 1 yogurt
- 1 frutto
# Cena 20:30
- 200 g pesce o carne bianca
- 60 g pane
- verdure`;
const MODIFICHE_DEMO = ['pizza al posto della pasta', 'pane in più', 'gelato invece della frutta', 'mangiato fuori: sushi', 'porzione più piccola'];
const EXTRA_DEMO = ['2 birre', 'cornetto al bar', 'qualche patatina', 'fetta di torta a una cena'];

// Generatore pseudo-casuale con seme: i dati demo sono sempre uguali
function rng(seme) {
  let s = seme >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const CARICHI = {
  'lancio-rotazionale-palla-medica': 4, 'chest-pass-palla-medica': 4, 'landmine-press-mezzo-inginocchio': 20,
  'panca-piana-bilanciere': 70, trazioni: 0, 'trap-bar-deadlift': 110, 'military-press-manubri-seduto': 20,
  'rematore-manubrio-1-braccio': 26, 'alzate-laterali': 10, 'curl-manubri': 12, 'french-press-manubrio': 14,
  'box-jump': 50, 'kettlebell-swing': 20, 'stacco-rumeno-1-gamba-kb': 16, 'suitcase-carry': 24,
  'back-squat': 90, 'panca-inclinata-manubri': 26, 'stacco-rumeno-bilanciere': 80, 'bulgarian-split-squat-manubri': 16,
  dip: 0, 'calf-raise-1-gamba': 0,
};

export async function attivaDemo() {
  localStorage.setItem('lifeos-demo', '1');
  location.reload();
}

export async function esciDemo() {
  localStorage.removeItem('lifeos-demo');
  db.chiudi();
  await db.eliminaDB(db.DB_DEMO);
  location.reload();
}

/** Riempie il database demo se è vuoto. */
export async function popolaDemoSeVuoto() {
  if (!db.inDemo() || S.giorni.size || S.sedute.length) return;
  const r = rng(42);
  const oggi = oggiISO();
  const sch0 = schedaAttiva();
  if (!sch0) return;
  // la scheda demo è iniziata 3 settimane fa: oggi siamo nella settimana 4
  const inizio = addGiorni(lunediDi(oggi), -21);
  const imp = impostazioni();
  await salvaImpostazioni({ dateInizio: { ...imp.dateInizio, [sch0.id]: inizio } });
  const sch = schedaAttiva();
  const da = addGiorni(inizio, -28);

  const { piano } = parseDietaTesto(DIETA_DEMO);
  const inizioDieta = addGiorni(oggi, -27);
  // se nella demo hai già caricato un piano (es. il tuo, per provarlo), non lo sostituisco
  if (!pianoDieta()) await salvaPianoDieta({ ...piano, dataInizio: inizioDieta });
  const pastiDemo = piano.schemi[0].pasti;

  let peso = 82.4;
  const zone = ['ginocchio dx', 'spalla sx', 'lombare'];
  for (const d of intervallo(da, addGiorni(oggi, -1))) {
    peso -= 0.035;
    const att = attivitaPrevista(impostazioni(), d);
    const stanco = r() < 0.15;
    const patch = {
      peso: r() < 0.85 ? arrotonda(peso + (r() - 0.5) * 0.9, 1) : undefined,
      salute: {
        sonno: arrotonda(stanco ? 5.6 + r() * 0.8 : 6.6 + r() * 1.5, 2),
        hrv: arrotonda(stanco ? 44 + r() * 8 : 54 + r() * 14, 1),
        fcr: arrotonda(stanco ? 55 + r() * 3 : 49 + r() * 4, 0),
        passi: Math.round(6000 + r() * 6500),
        walking: Math.round(r() < 0.75 ? 20 + r() * 45 : 0),
      },
      checkin: {
        energia: stanco ? 2 + Math.round(r()) : 3 + Math.round(r() * 2),
        umore: 3 + Math.round(r() * 2),
        stress: 1 + Math.round(r() * 3),
        dolori: r() < 0.1 ? 3 : 1 + Math.round(r()),
      },
      attivita: {
        kick: att === 'kick' && r() < 0.9 ? true : undefined,
        sparring: att === 'sparring' && r() < 0.9 ? true : undefined,
        mobilita: r() < 0.6 ? true : undefined,
      },
    };
    if (patch.checkin.dolori >= 3) patch.checkin.dove = zone[Math.floor(r() * zone.length)];
    if (d >= inizioDieta) {
      const pasti = {};
      for (const p of pastiDemo) {
        const x = r();
        if (x < 0.8) pasti[p.id] = { s: 'ok', n: p.nome, o: p.opzioni.length > 1 && r() < 0.3 ? 1 : undefined };
        else if (x < 0.9) pasti[p.id] = { s: 'mod', n: p.nome, nota: MODIFICHE_DEMO[Math.floor(r() * MODIFICHE_DEMO.length)] };
        else if (x < 0.96) pasti[p.id] = { s: 'no', n: p.nome };
      }
      patch.dieta = {
        pasti, prev: pastiDemo.map(p => [p.id, p.nome]), schema: piano.schemi[0].id, ob: piano.acquaObiettivoMl,
        acqua: Math.round((1750 + r() * 1500) / 250) * 250,
        extra: r() < 0.12 ? EXTRA_DEMO[Math.floor(r() * EXTRA_DEMO.length)] : undefined,
      };
    }
    await aggiornaGiorno(d, patch);
  }

  for (let i = 0; i <= 4; i++) {
    const d = addGiorni(da, i * 14);
    if (d >= oggi) break;
    await salvaCirconferenze({ data: d, vita: arrotonda(86 - i * 0.6, 1), fianchi: arrotonda(100 - i * 0.4, 1), petto: arrotonda(104 + i * 0.1, 1), braccio: arrotonda(38.4 + i * 0.1, 1), coscia: arrotonda(60 - i * 0.2, 1), collo: 39.5 });
  }

  // sedute: dal primo giorno della scheda fino a ieri
  for (const d of intervallo(sch.dataInizio, addGiorni(oggi, -1))) {
    const id = attivitaPrevista(impostazioni(), d);
    if (id !== 'A' && id !== 'B') continue;
    const n = settimanaDi(sch, d);
    if (n < 1 || n > durata(sch)) continue;
    const def = sedutaDef(sch, id);
    const inizioTs = new Date(d + 'T19:00:00').getTime();
    const sed = { id: uid(), schedaId: sch.id, settimana: n, seduta: id, data: d, stato: 'chiusa', inizio: inizioTs, fine: inizioTs + 78 * 60000, durata: 75 + Math.round(r() * 10), riduzione: 'nessuna', riscaldamento: def && sch.riscaldamento.map(() => true), defaticamento: sch.defaticamento.map(() => r() < 0.7), note: n === 2 && id === 'A' ? 'Spalla dx un po\' rigida sulla military.' : '', esercizi: {} };
    for (const slot of def.esercizi) {
      const v = slot.varianti[0];
      const p = prescrizione(slot, n);
      const base = CARICHI[v.id] ?? 10;
      const kg = arrotonda(base + (v.inc || 0) * Math.max(0, n - 2), 2);
      const rip = slot.rip.min === slot.rip.max ? slot.rip.max : Math.min(slot.rip.max, slot.rip.min + n - 1);
      sed.esercizi[slot.cod] = {
        varId: v.id, previste: p.serie, ripMin: slot.rip.min, ripMax: slot.rip.max, rir: p.rir, rirMin: p.rirMin,
        rirReale: slot.prog && p.rirMin != null ? p.rirMin : null,
        serie: Array.from({ length: p.serie }, (_, k) => ({ kg: v.carico === 'nessuno' ? null : kg, rip: Math.max(slot.rip.min, rip - (k === p.serie - 1 && r() < 0.4 ? 1 : 0)), ok: true, t: inizioTs + k * 120000 })),
      };
    }
    await salvaSeduta(sed);
  }
}
