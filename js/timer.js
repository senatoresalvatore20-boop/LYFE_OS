// Timer di recupero: parte da solo quando confermi una serie.
// Primo avviso al minimo del recupero, secondo al massimo (es. 2' e 3').
// Si basa sull'orologio, non sui "tick": se blocchi lo schermo e torni, il tempo è giusto.

import { esc, ICONE } from './util.js';
import { impostazioni } from './store.js';

const CHIAVE = 'lifeos-timer';
let stato = null;   // { inizio, min, max, titolo, prossimo, avvisato1, avvisato2 }
let intervallo = null;
let audio = null;

export function sbloccaAudio() {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch { /* niente audio */ }
}

function beep(volte = 2) {
  if (!impostazioni().suonoTimer) return;
  try {
    sbloccaAudio();
    if (!audio) return;
    const t0 = audio.currentTime;
    for (let i = 0; i < volte; i++) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'sine';
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + i * 0.22 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.22 + 0.16);
      o.connect(g).connect(audio.destination);
      o.start(t0 + i * 0.22);
      o.stop(t0 + i * 0.22 + 0.18);
    }
  } catch { /* ignora */ }
  // Vibrazione: funziona su Android, su iPhone Safari non la supporta
  if (navigator.vibrate) navigator.vibrate([180, 80, 180]);
}

const fmt = s => {
  const a = Math.abs(Math.round(s));
  return `${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
};

function salva() {
  if (stato) localStorage.setItem(CHIAVE, JSON.stringify(stato));
  else localStorage.removeItem(CHIAVE);
}

function el() { return document.getElementById('timer'); }

function disegna() {
  const box = el();
  if (!box) return;
  if (!stato) { box.hidden = true; document.body.classList.remove('con-timer'); return; }
  const trascorsi = (Date.now() - stato.inizio) / 1000;
  const restaMin = stato.min - trascorsi;
  const restaMax = stato.max - trascorsi;
  let fase, testo;
  if (restaMin > 0) { fase = 'attesa'; testo = fmt(restaMin); }
  else if (restaMax > 0) { fase = 'pronto'; testo = fmt(restaMax); }
  else { fase = 'oltre'; testo = '+' + fmt(-restaMax); }
  if (fase !== 'attesa' && !stato.avvisato1) { stato.avvisato1 = true; salva(); beep(2); }
  if (fase === 'oltre' && stato.max > stato.min && !stato.avvisato2) { stato.avvisato2 = true; salva(); beep(1); }
  const perc = Math.min(1, trascorsi / stato.min);
  const etich = fase === 'attesa' ? 'Recupero' : fase === 'pronto' ? (stato.max > stato.min ? 'Pronto · fino a' : 'Pronto') : 'Oltre il recupero';
  box.hidden = false;
  document.body.classList.add('con-timer');
  box.className = `timer timer-${fase}`;
  box.innerHTML = `
    <div class="timer-barra" style="transform:scaleX(${perc})"></div>
    <div class="timer-testo">
      <div class="timer-etic">${etich}${stato.titolo ? ' · ' + esc(stato.titolo) : ''}</div>
      ${stato.prossimo ? `<div class="timer-prossimo">Poi: ${esc(stato.prossimo)}</div>` : ''}
    </div>
    <div class="timer-tempo">${testo}</div>
    <button class="timer-btn" data-timer="+30" aria-label="Aggiungi 30 secondi">+30"</button>
    <button class="timer-btn timer-x" data-timer="stop" aria-label="Chiudi il timer">${ICONE.x}</button>`;
}

export function avviaTimer({ min, max, titolo = '', prossimo = '' }) {
  stato = { inizio: Date.now(), min, max: Math.max(min, max), titolo, prossimo, avvisato1: false, avvisato2: false };
  salva();
  avviaCiclo();
}

export function fermaTimer() {
  stato = null;
  salva();
  clearInterval(intervallo);
  intervallo = null;
  disegna();
}

function avviaCiclo() {
  clearInterval(intervallo);
  disegna();
  intervallo = setInterval(() => {
    disegna();
    // dopo 2 minuti oltre il massimo il timer si chiude da solo
    if (stato && Date.now() - stato.inizio > (stato.max + 120) * 1000) fermaTimer();
  }, 250);
}

/** All'avvio dell'app: riprende un timer lasciato a metà. */
export function initTimer() {
  try { stato = JSON.parse(localStorage.getItem(CHIAVE) || 'null'); } catch { stato = null; }
  if (stato && Date.now() - stato.inizio > (stato.max + 120) * 1000) stato = null;
  if (stato) avviaCiclo();
  el()?.addEventListener('click', e => {
    const b = e.target.closest('[data-timer]');
    if (!b || !stato) return;
    if (b.dataset.timer === 'stop') fermaTimer();
    else if (b.dataset.timer === '+30') {
      stato.min += 30; stato.max += 30; stato.avvisato1 = false; stato.avvisato2 = false; salva(); disegna();
    }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) disegna(); });
}

// ---------- Schermo sempre acceso durante la seduta ----------
let wakeLock = null;
let vuoleWake = false;

export async function schermoAcceso(attivo) {
  vuoleWake = attivo;
  if (!('wakeLock' in navigator)) return false;
  try {
    if (attivo && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!attivo && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
    return true;
  } catch { return false; }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && vuoleWake && !wakeLock) schermoAcceso(true);
});
