// Avvio dell'app: dati, navigazione, service worker (offline + aggiornamenti).

import { carica } from './store.js';
import { inDemo } from './db.js';
import { popolaDemoSeVuoto, esciDemo } from './demo.js';
import { caricaDietaInclusa } from './dieta.js';
import { initTimer, sbloccaAudio, schermoAcceso } from './timer.js';
import { ICONE, $, $$, toast, debounce, esc } from './util.js';
import { ridisegnaTutti } from './grafici.js';
import * as oggi from './viste/oggi.js';
import * as palestra from './viste/palestra.js';
import * as dieta from './viste/dieta.js';
import * as corpo from './viste/corpo.js';
import * as salute from './viste/salute.js';
import * as report from './viste/report.js';
import * as impostazioni from './viste/impostazioni.js';

const VISTE = { oggi, palestra, dieta, corpo, salute, report, impostazioni };

export const app = {
  vista: null,
  params: {},
  vai,
  ridisegna,
  aggiornaBanner,
  cercaAggiornamento,
  applicaAggiornamento,
  sw: null,               // registrazione del service worker
  aggiornamentoPronto: false,
  persistente: null,      // storage persistente concesso?
};

// ---------- Navigazione ----------
async function vai(nome, params = {}) {
  if (!VISTE[nome]) nome = 'oggi';
  app.params = params;
  if (location.hash !== '#' + nome) {
    history.pushState(null, '', '#' + nome);
  }
  await mostra(nome, true);
}

async function mostra(nome, scrollSu) {
  const prec = app.vista;
  if (prec && prec !== nome && VISTE[prec].esci) VISTE[prec].esci();
  app.vista = nome;
  const v = VISTE[nome];
  $('#titolo').textContent = v.titolo;
  document.title = nome === 'oggi' ? 'LifeOS' : `${v.titolo} · LifeOS`;
  $('#btn-indietro').hidden = nome !== 'impostazioni';
  $('#btn-imp').hidden = nome === 'impostazioni';
  for (const t of $$('.tab')) t.classList.toggle('attiva', t.dataset.vista === nome);
  const el = $('#vista');
  try {
    await v.mostra(el, app, app.params);
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="card"><div class="avviso-titolo">${ICONE.allerta} Errore</div><p class="sec piccolo">${esc(e.message || e)}</p></div>`;
  }
  app.params = {};
  if (scrollSu) window.scrollTo(0, 0);
}

/** Ridisegna la vista corrente mantenendo la posizione di scorrimento. */
async function ridisegna() {
  const y = window.scrollY;
  await mostra(app.vista, false);
  window.scrollTo(0, y);
}

window.addEventListener('popstate', () => mostra(nomeDaHash(), true));
function nomeDaHash() {
  const h = location.hash.replace('#', '');
  return VISTE[h] ? h : 'oggi';
}

// ---------- Banner (demo, aggiornamento disponibile) ----------
export function aggiornaBanner() {
  const b = $('#banner');
  let h = '';
  if (inDemo()) h += `<div class="banner"><span>Modalità demo · dati di prova</span><button data-banner="esci-demo">Esci e cancella</button></div>`;
  if (app.aggiornamentoPronto) h += `<div class="banner"><span>Nuova versione di LifeOS pronta</span><button data-banner="aggiorna">Aggiorna</button></div>`;
  b.innerHTML = h;
  document.body.classList.toggle('con-banner', !!h);
}

// ---------- Service worker ----------
let ricaricaRichiesta = false;

async function registraSW() {
  if (!('serviceWorker' in navigator)) return;
  // In sviluppo su 127.0.0.1 niente cache, così le modifiche si vedono subito
  if (location.hostname === '127.0.0.1') return;
  try {
    const reg = await navigator.serviceWorker.register('sw.js');
    app.sw = reg;
    if (reg.waiting && navigator.serviceWorker.controller) segnalaAggiornamento();
    reg.addEventListener('updatefound', () => {
      const nuovo = reg.installing;
      nuovo?.addEventListener('statechange', () => {
        if (nuovo.state === 'installed' && navigator.serviceWorker.controller) segnalaAggiornamento();
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!ricaricaRichiesta) return;
      location.reload();
    });
    // controllo silenzioso a ogni avvio
    reg.update().catch(() => {});
  } catch (e) {
    console.warn('Service worker non registrato', e);
  }
}

function segnalaAggiornamento() {
  app.aggiornamentoPronto = true;
  aggiornaBanner();
}

/** Attiva la versione nuova già scaricata e ricarica (i dati restano dove sono). */
export function applicaAggiornamento() {
  const w = app.sw?.waiting;
  if (!w) { location.reload(); return; }
  ricaricaRichiesta = true;
  w.postMessage('ATTIVA');
  // se per qualche motivo controllerchange non arriva, ricarica comunque
  setTimeout(() => location.reload(), 3000);
}

/**
 * Pulsante "Cerca aggiornamenti".
 * Restituisce 'nessun-sw' | 'ultima' | 'pronta' (e in quel caso aggiorna e ricarica).
 */
export async function cercaAggiornamento() {
  const reg = app.sw;
  if (!reg) return 'nessun-sw';
  await reg.update();
  const inst = reg.installing;
  if (inst) {
    await new Promise(ok => {
      const fine = () => { if (inst.state === 'installed' || inst.state === 'redundant' || inst.state === 'activated') ok(); };
      inst.addEventListener('statechange', fine);
      fine();
      setTimeout(ok, 15000);
    });
  }
  if (reg.waiting) { applicaAggiornamento(); return 'pronta'; }
  return 'ultima';
}

// ---------- Avvio ----------
async function avvia() {
  window.__lifeosAvviato = true;
  $('#btn-imp').innerHTML = ICONE.imp;
  $('#btn-indietro').innerHTML = ICONE.sx;
  for (const t of $$('.tab')) t.querySelector('.tab-ico').innerHTML = ICONE[t.dataset.vista];

  document.querySelector('.tabbar').addEventListener('click', e => {
    const t = e.target.closest('.tab');
    if (!t) return;
    if (t.dataset.vista === app.vista) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    vai(t.dataset.vista);
  });
  $('#btn-imp').addEventListener('click', () => vai('impostazioni'));
  $('#btn-indietro').addEventListener('click', () => (history.length > 1 ? history.back() : vai('oggi')));
  $('#banner').addEventListener('click', e => {
    const b = e.target.closest('[data-banner]');
    if (!b) return;
    if (b.dataset.banner === 'esci-demo') esciDemo();
    if (b.dataset.banner === 'aggiorna') applicaAggiornamento();
  });
  // Il primo tocco "sblocca" l'audio del timer (regola di iOS)
  document.addEventListener('pointerdown', sbloccaAudio, { once: true, capture: true });

  try {
    await carica();
    if (!inDemo()) await caricaDietaInclusa();
    await popolaDemoSeVuoto();
  } catch (e) {
    $('#vista').innerHTML = `<div class="card avviso"><div class="avviso-titolo">${ICONE.allerta} Impossibile aprire i dati</div><p class="piccolo">${esc(e.message || e)}</p></div>`;
    return;
  }

  // Chiedi al browser di non cancellare i dati (storage persistente)
  if (navigator.storage?.persist) {
    try {
      app.persistente = await navigator.storage.persisted();
      if (!app.persistente) app.persistente = await navigator.storage.persist();
    } catch { app.persistente = null; }
  }

  aggiornaBanner();
  initTimer();
  await mostra(nomeDaHash(), true);
  registraSW();

  window.addEventListener('resize', debounce(() => ridisegnaTutti(), 250));
  // Tornando all'app dopo ore, "oggi" potrebbe essere cambiato
  let ultimoGiorno = new Date().toDateString();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const ora = new Date().toDateString();
    if (ora !== ultimoGiorno) { ultimoGiorno = ora; ridisegna(); }
  });

  // Solo per i test in locale
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    window.__lifeos = { app, ...(await import('./store.js')), backup: await import('./backup.js'), dieta: await import('./dieta.js') };
  }
}

window.addEventListener('error', e => console.error(e.error || e.message));
window.addEventListener('unhandledrejection', e => console.error(e.reason));

avvia();

export { schermoAcceso, toast };
