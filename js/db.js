// Accesso a IndexedDB. Tutto qui è "basso livello": la logica sta in store.js.
//
// Due database separati:
//  - "lifeos"      i dati reali
//  - "lifeos-demo" i dati di prova (si cancella con un tocco, non tocca quelli reali)

export const DB_REALE = 'lifeos';
export const DB_DEMO = 'lifeos-demo';
const VERSIONE_IDB = 1; // struttura degli archivi (non dei dati: quella è SCHEMA_DATI in store.js)

export const ARCHIVI = {
  giorni: 'data',        // un record per giorno: peso, check-in, salute, attività
  sedute: 'id',          // sedute in palestra
  circonferenze: 'data', // misure
  schede: 'id',          // schede di allenamento (attiva + storico)
  meta: 'chiave',        // impostazioni, versione schema, ultimo backup...
  copie: 'id',           // copie automatiche prima di "sostituisci" o "cancella"
};

let db = null;

export function inDemo() {
  return localStorage.getItem('lifeos-demo') === '1';
}
export function nomeDB() {
  return inDemo() ? DB_DEMO : DB_REALE;
}

export function apri() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(nomeDB(), VERSIONE_IDB);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const [nome, chiave] of Object.entries(ARCHIVI)) {
        if (!d.objectStoreNames.contains(nome)) d.createObjectStore(nome, { keyPath: chiave });
      }
    };
    r.onsuccess = () => {
      db = r.result;
      db.onversionchange = () => { db.close(); location.reload(); };
      ok(db);
    };
    r.onerror = () => ko(r.error);
    r.onblocked = () => ko(new Error('Database bloccato: chiudi le altre schede di LifeOS.'));
  });
}

export function chiudi() {
  if (db) { db.close(); db = null; }
}

function req2p(r) {
  return new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
}
function fineTx(tx) {
  return new Promise((ok, ko) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => ko(tx.error);
    tx.onabort = () => ko(tx.error || new Error('Transazione annullata'));
  });
}

export function tutti(archivio) {
  return req2p(db.transaction(archivio).objectStore(archivio).getAll());
}
export function leggi(archivio, chiave) {
  return req2p(db.transaction(archivio).objectStore(archivio).get(chiave));
}
export async function metti(archivio, valore) {
  const tx = db.transaction(archivio, 'readwrite');
  tx.objectStore(archivio).put(valore);
  return fineTx(tx);
}
export async function togli(archivio, chiave) {
  const tx = db.transaction(archivio, 'readwrite');
  tx.objectStore(archivio).delete(chiave);
  return fineTx(tx);
}

/** Sostituisce il contenuto degli archivi indicati in un'unica transazione. */
export async function riscrivi(contenuto) {
  const nomi = Object.keys(contenuto);
  const tx = db.transaction(nomi, 'readwrite');
  for (const nome of nomi) {
    const os = tx.objectStore(nome);
    os.clear();
    for (const v of contenuto[nome]) os.put(v);
  }
  return fineTx(tx);
}

/** Scrive (put) molti record in un'unica transazione, senza svuotare. */
export async function mettiMolti(contenuto) {
  const nomi = Object.keys(contenuto);
  const tx = db.transaction(nomi, 'readwrite');
  for (const nome of nomi) {
    const os = tx.objectStore(nome);
    for (const v of contenuto[nome]) os.put(v);
  }
  return fineTx(tx);
}

export function eliminaDB(nome) {
  return new Promise((ok, ko) => {
    const r = indexedDB.deleteDatabase(nome);
    r.onsuccess = () => ok();
    r.onerror = () => ko(r.error);
    r.onblocked = () => ok();
  });
}
