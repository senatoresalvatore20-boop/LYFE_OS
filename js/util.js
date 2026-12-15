// Funzioni di servizio: date, numeri in formato italiano, DOM, piccoli componenti.

export const GIORNI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
export const GIORNI_BREVI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
export const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

// ---------- DOM ----------
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

export function esc(s) {
  if (s == null) return '';
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Date (sempre stringhe locali AAAA-MM-GG) ----------
const pad = n => String(n).padStart(2, '0');

export function isoDa(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function oggiISO() { return isoDa(new Date()); }

// Mezzogiorno locale: evita sorprese con l'ora legale.
export function dataDa(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}
export function addGiorni(iso, n) {
  const d = dataDa(iso);
  d.setDate(d.getDate() + n);
  return isoDa(d);
}
// Giorni da a fino a b (b - a).
export function diffGiorni(a, b) {
  return Math.round((dataDa(b) - dataDa(a)) / 86400000);
}
// 0 = lunedì ... 6 = domenica
export function giornoSett(iso) { return (dataDa(iso).getDay() + 6) % 7; }
export function lunediDi(iso) { return addGiorni(iso, -giornoSett(iso)); }
export function isoValida(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = dataDa(s);
  return isoDa(d) === s;
}
export function intervallo(da, a) {
  const out = [];
  for (let d = da; d <= a; d = addGiorni(d, 1)) out.push(d);
  return out;
}

export const fmtGM = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—';
export const fmtGMA = iso => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—';
export const fmtGiornoBreve = iso => `${GIORNI_BREVI[giornoSett(iso)]} ${fmtGM(iso)}`;
export function fmtLungo(iso, conAnno = false) {
  const d = dataDa(iso);
  const s = `${GIORNI[giornoSett(iso)].toLowerCase()} ${d.getDate()} ${MESI[d.getMonth()]}`;
  return conAnno ? `${s} ${d.getFullYear()}` : s;
}
export function fmtOra(ts) {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function giorniFa(ts) {
  if (!ts) return null;
  return diffGiorni(isoDa(new Date(ts)), oggiISO());
}

// ---------- Numeri ----------
// Accetta virgola o punto, spazi; restituisce null se vuoto o non valido.
export function parseNum(s) {
  if (s == null) return null;
  if (typeof s === 'number') return isFinite(s) ? s : null;
  const t = String(s).trim().replace(/\s/g, '').replace(',', '.');
  if (t === '' || t === '.' || t === '-') return null;
  const n = Number(t);
  return isFinite(n) ? n : null;
}

export function arrotonda(n, dec = 0) {
  const f = 10 ** dec;
  return Math.round(n * f) / f;
}

/**
 * Numero in formato italiano.
 * dec: decimali; trim: toglie gli zeri finali (80,0 → 80);
 * segno: mostra + e − ; migliaia: 9100 → 9.100
 */
export function fmtNum(n, dec = 1, { trim = false, segno = false, migliaia = false } = {}) {
  if (n == null || !isFinite(n)) return '—';
  let v = arrotonda(n, dec);
  if (Object.is(v, -0)) v = 0;
  let s = Math.abs(v).toFixed(dec);
  if (trim && s.includes('.')) s = s.replace(/\.?0+$/, '');
  let [int, frac] = s.split('.');
  if (migliaia) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  s = frac ? `${int},${frac}` : int;
  if (v < 0) s = '−' + s;
  else if (segno && v > 0) s = '+' + s;
  return s;
}
export const fmtKg = n => fmtNum(n, 2, { trim: true });

export function media(arr) {
  const v = arr.filter(x => x != null && isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
export function devStd(arr) {
  const v = arr.filter(x => x != null && isFinite(x));
  if (v.length < 2) return null;
  const m = media(v);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}
export function somma(arr) {
  return arr.filter(x => x != null && isFinite(x)).reduce((a, b) => a + b, 0);
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function clona(o) {
  return o == null ? o : JSON.parse(JSON.stringify(o));
}

// Unione profonda: i valori undefined in b non sovrascrivono; null cancella.
export function unisciProfondo(a, b) {
  const out = Array.isArray(a) ? [...a] : { ...(a || {}) };
  for (const [k, v] of Object.entries(b || {})) {
    if (v === undefined) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = unisciProfondo(out[k], v);
    else out[k] = v;
  }
  return out;
}

export function debounce(fn, ms = 400) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ---------- Feedback ----------
let toastTimer;
export function toast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visibile');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visibile'), ms);
}

/**
 * Foglio dal basso (stile iOS). Restituisce { el, chiudi }.
 * contenuto: stringa HTML. onClick: delega dei click con data-az.
 */
export function apriFoglio(contenuto, { titolo = '', onClick = null, onChiudi = null } = {}) {
  const radice = document.getElementById('fogli');
  const wrap = document.createElement('div');
  wrap.className = 'foglio-wrap';
  wrap.innerHTML = `
    <div class="foglio-fondo" data-az="chiudi-foglio"></div>
    <div class="foglio" role="dialog" aria-modal="true" aria-label="${esc(titolo)}">
      <div class="foglio-testa">
        <div class="foglio-titolo">${esc(titolo)}</div>
        <button class="btn-icona" data-az="chiudi-foglio" aria-label="Chiudi">${ICONE.x}</button>
      </div>
      <div class="foglio-corpo">${contenuto}</div>
    </div>`;
  radice.appendChild(wrap);
  document.body.classList.add('foglio-aperto');
  requestAnimationFrame(() => wrap.classList.add('aperto'));
  const chiudi = () => {
    wrap.classList.remove('aperto');
    setTimeout(() => {
      wrap.remove();
      if (!radice.children.length) document.body.classList.remove('foglio-aperto');
    }, 220);
    onChiudi && onChiudi();
  };
  wrap.addEventListener('click', e => {
    const t = e.target.closest('[data-az]');
    if (!t) return;
    if (t.dataset.az === 'chiudi-foglio') { chiudi(); return; }
    onClick && onClick(e, t, chiudi);
  });
  return { el: wrap, chiudi };
}

// Icone SVG (tratto, 24×24)
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONE = {
  oggi: svg('<rect x="3.5" y="4.5" width="17" height="16" rx="3"/><path d="M3.5 9.5h17M8 2.8v3.4M16 2.8v3.4"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/>'),
  palestra: svg('<path d="M6.5 8v8M17.5 8v8M3.5 10v4M20.5 10v4M6.5 12h11"/>'),
  corpo: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 9.5a5.5 5.5 0 0 1 8 0"/><path d="M12 12.5l1.6-2.6"/>'),
  salute: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/><path d="M7 12.5h2.6l1.3-2.3 2 4.4 1.3-2.1H17"/>'),
  report: svg('<path d="M7 3.5h7l4.5 4.5v12.5H7z"/><path d="M14 3.5V8h4.5M9.8 12.5h5.5M9.8 16h5.5"/>'),
  imp: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  ok: svg('<path d="M5 12.5l4.2 4.2L19 7"/>'),
  piu: svg('<path d="M12 5v14M5 12h14"/>'),
  meno: svg('<path d="M5 12h14"/>'),
  sx: svg('<path d="M15 5l-7 7 7 7"/>'),
  dx: svg('<path d="M9 5l7 7-7 7"/>'),
  su: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  info: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>'),
  allerta: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'),
  copia: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
  condividi: svg('<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M6.5 11H5.5v9.5h13V11h-1"/>'),
  incolla: svg('<rect x="5.5" y="4.5" width="13" height="16" rx="2"/><path d="M9 4.5V3.5h6v1M9 11h6M9 15h4"/>'),
  timer: svg('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M10 2.8h4"/>'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
  cestino: svg('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>'),
  aggiorna: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/>'),
  scarica: svg('<path d="M12 3.5v11M8 10.5l4 4 4-4M5 19.5h14"/>'),
  carica: svg('<path d="M12 14.5v-11M8 7.5l4-4 4 4M5 19.5h14"/>'),
  dieta: svg('<path d="M6 3v5a2.5 2.5 0 0 0 5 0V3M8.5 3v18"/><path d="M17.5 21V3c-2 1.2-3 3.8-3 7v3.5h3"/>'),
  acqua: svg('<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/>'),
  matita: svg('<path d="M4.5 19.5h4l10-10-4-4-10 10z"/><path d="M13 7l4 4"/>'),
};
