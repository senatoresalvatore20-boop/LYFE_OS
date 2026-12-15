// Backup: esporta (foglio di condivisione iOS → File › iCloud Drive › LifeOS), importa, schede.

import { creaBackup, setMeta, migraDati, SCHEMA_DATI } from './store.js';
import { oggiISO, isoValida } from './util.js';

export function nomeFileBackup() {
  return `lifeos-backup-${oggiISO()}.json`;
}

function scarica(testo, nome) {
  const url = URL.createObjectURL(new Blob([testo], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Esporta il backup. Va chiamata direttamente dal tocco (niente await prima di share):
 * iOS apre il foglio di condivisione solo se la richiesta nasce da un gesto.
 * Restituisce 'condiviso' | 'scaricato' | 'annullato'.
 */
export async function esportaBackup() {
  const testo = JSON.stringify(creaBackup());
  const nome = nomeFileBackup();
  const file = new File([testo], nome, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Backup LifeOS' });
      await setMeta('ultimoBackup', Date.now());
      return 'condiviso';
    } catch (e) {
      if (e.name === 'AbortError') return 'annullato';
      console.warn('Condivisione non riuscita, uso il download', e);
    }
  }
  scarica(testo, nome);
  await setMeta('ultimoBackup', Date.now());
  return 'scaricato';
}

/** Legge e controlla un file di backup. Restituisce { info, dati } (dati già migrati). */
export async function leggiBackup(file) {
  const testo = await file.text();
  let j;
  try { j = JSON.parse(testo); } catch { throw new Error('Il file non è un JSON valido.'); }
  if (!j || j.app !== 'LifeOS' || !j.dati) throw new Error('Questo file non è un backup di LifeOS.');
  if ((j.schema || 1) > SCHEMA_DATI) throw new Error('Il backup viene da una versione più nuova di LifeOS: aggiorna l\'app e riprova.');
  const d = migraDati(j.dati, j.schema || 1);
  const dati = {
    giorni: (d.giorni || []).filter(g => g && isoValida(g.data)),
    sedute: (d.sedute || []).filter(s => s && s.id && isoValida(s.data)),
    circonferenze: (d.circonferenze || []).filter(c => c && isoValida(c.data)),
    schede: (d.schede || []).filter(s => s && s.id && Array.isArray(s.sedute)),
    meta: (d.meta || []).filter(m => m && m.chiave),
  };
  return { info: { creato: j.creato, versioneApp: j.versioneApp, schema: j.schema }, dati };
}

export function anteprima(dati) {
  const g = dati.giorni;
  const date = [...g.map(x => x.data), ...dati.sedute.map(x => x.data)].sort();
  return {
    sedute: dati.sedute.length,
    pesate: g.filter(x => x.peso != null).length,
    checkin: g.filter(x => x.checkin && Object.keys(x.checkin).length).length,
    salute: g.filter(x => x.salute && Object.keys(x.salute).length).length,
    dieta: g.filter(x => x.dieta && Object.keys(x.dieta).length).length,
    pianoDieta: !!(dati.meta || []).find(m => m.chiave === 'pianoDieta')?.valore,
    circonferenze: dati.circonferenze.length,
    schede: dati.schede.length,
    da: date[0] || null,
    a: date[date.length - 1] || null,
  };
}

/** Controlla una scheda da importare. Restituisce la scheda o lancia un errore leggibile. */
export async function leggiScheda(file) {
  let s;
  try { s = JSON.parse(await file.text()); } catch { throw new Error('Il file non è un JSON valido.'); }
  const errori = [];
  if (s.formato !== 'lifeos-scheda') errori.push('manca "formato": "lifeos-scheda"');
  if (!s.id) errori.push('manca "id"');
  if (!s.nome) errori.push('manca "nome"');
  if (!isoValida(s.dataInizio)) errori.push('"dataInizio" deve essere AAAA-MM-GG');
  if (!Array.isArray(s.settimane) || !s.settimane.length) errori.push('"settimane" mancante');
  if (!Array.isArray(s.sedute) || !s.sedute.length) errori.push('"sedute" mancante');
  const n = s.settimane?.length || 0;
  for (const sed of s.sedute || []) {
    if (!sed.id) errori.push('una seduta non ha "id"');
    for (const e of sed.esercizi || []) {
      const dove = `${sed.id} ${e.cod || '?'}`;
      if (!e.cod) errori.push(`${dove}: manca "cod"`);
      if (!e.rip || e.rip.min == null || e.rip.max == null) errori.push(`${dove}: "rip" deve avere min e max`);
      if (!Array.isArray(e.serie) || e.serie.length !== n) errori.push(`${dove}: "serie" deve avere ${n} valori`);
      if (e.rir && e.rir.length !== n) errori.push(`${dove}: "rir" deve avere ${n} valori`);
      if (!Array.isArray(e.rec) || e.rec.length !== 2) errori.push(`${dove}: "rec" deve essere [min, max] in secondi`);
      if (!Array.isArray(e.varianti) || !e.varianti.length || e.varianti.some(v => !v.id || !v.nome)) errori.push(`${dove}: "varianti" con id e nome`);
    }
  }
  if (errori.length) throw new Error('Scheda non valida: ' + errori.slice(0, 5).join('; ') + (errori.length > 5 ? '…' : ''));
  s.settimaneTrovaCarichi ||= [];
  s.settimaneScarico ||= [];
  s.promemoria ||= [];
  s.riscaldamento ||= [];
  s.defaticamento ||= [];
  return s;
}
