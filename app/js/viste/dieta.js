// Dieta: pasti del tuo piano (fatto / modificato / saltato), acqua, fuori piano, settimana, piano.

import {
  oggiISO, addGiorni, lunediDi, fmtLungo, fmtGMA, fmtNum, parseNum, diffGiorni,
  esc, ICONE, toast, debounce, apriFoglio, GIORNI_BREVI,
} from '../util.js';
import {
  pianoDieta, salvaPianoDieta, eliminaPianoDieta, leggiPiano, dietaInTesto,
  giornoDieta, segnaPasto, notaPasto, sceglieOpzione, aggiungiAcqua, impostaAcqua, salvaExtra,
  fmtLitri, etichettaOpzione, STATI, caricaDietaInclusa,
} from '../dieta.js';
import { inDemo } from '../db.js';

export const titolo = 'Dieta';
let giornoSel = null;

const ESEMPIO = `DIETA: Il mio piano
ACQUA: 3 L

# Colazione 07:30
- 170 g yogurt greco
- 40 g fiocchi d'avena
oppure
- 2 fette di pane integrale
- 30 g bresaola

# Pranzo 13:00
- 90 g pasta integrale
- verdure a piacere
NOTA: olio a crudo, 1 cucchiaio

# Cena 20:30
- 200 g pesce o carne bianca
- 60 g pane`;

const GUIDA_FORMATO = `
  <details class="piega"><summary><span class="sec piccolo">Come si scrive il piano</span></summary>
    <ul class="sec piccolo" style="padding-left:18px;margin:4px 0 8px;line-height:1.55">
      <li><code>DIETA: nome</code> e <code>ACQUA: 3 L</code> (facoltativi).</li>
      <li>Ogni pasto inizia con <code># Nome ora</code>, es. <code># Pranzo 13:00</code>. Vanno bene anche righe come <code>Colazione:</code>.</li>
      <li>Un alimento per riga, con o senza <code>-</code> davanti.</li>
      <li><code>oppure</code> da solo su una riga: inizia un'alternativa dello stesso pasto.</li>
      <li><code>NOTA: …</code> sotto un pasto: indicazione per quel pasto.</li>
      <li>Giornate diverse? <code>== Allenamento: mar, sab</code> prima dei suoi pasti, poi <code>== Altri giorni</code>.</li>
    </ul>
  </details>`;

// ---------- Pezzi ----------
function cardAcqua(gd) {
  const ob = gd.obiettivo;
  const perc = ob ? Math.min(100, Math.round((gd.acqua / ob) * 100)) : 0;
  const stato = !ob ? '' : gd.acqua >= ob ? '<span class="acc">obiettivo raggiunto ✓</span>' : `mancano ${fmtLitri(ob - gd.acqua)}`;
  return `<div class="card">
    <div class="card-titolo">Acqua <span class="ter">${ob ? 'obiettivo ' + fmtLitri(ob) : 'nessun obiettivo nel piano'}</span></div>
    <div class="riga-sp">
      <button class="acqua-tot" data-az="acqua-scrivi" aria-label="Scrivi il totale di acqua"><span class="enorme">${fmtNum(gd.acqua / 1000, 2, { trim: true })}</span> <span class="sec">L</span></button>
      <span class="sec piccolo">${stato}</span>
    </div>
    ${ob ? `<div class="barra" role="progressbar" aria-valuenow="${perc}" aria-valuemin="0" aria-valuemax="100"><div style="width:${perc}%"></div></div>` : '<div class="spazio"></div>'}
    <div class="acqua-btn">
      <button class="btn btn-piccolo" data-az="acqua" data-ml="250">+250 ml</button>
      <button class="btn btn-piccolo" data-az="acqua" data-ml="500">+500 ml</button>
      <button class="btn btn-piccolo" data-az="acqua" data-ml="1000">+1 L</button>
      <button class="btn btn-piccolo" data-az="acqua" data-ml="-250" aria-label="Togli 250 ml" ${gd.acqua ? '' : 'disabled'}>−250</button>
    </div>
  </div>`;
}

function cardPasto(p) {
  const s = p.reg?.s || null;
  const oi = p.reg?.o ?? 0;
  const opz = p.opzioni[oi] || p.opzioni[0];
  const pill = s ? `<span class="pill ${s === 'no' ? '' : 'acc'}">${STATI[s].nome}${s === 'ok' ? ' ✓' : ''}</span>` : '';
  return `<div class="card pasto ${s ? 'segnato-' + s : ''}" data-pasto="${esc(p.id)}">
    <div class="riga-sp">
      <div class="flex1"><div class="pasto-nome">${esc(p.nome)}</div>${p.ora ? `<div class="ter piccolo">${esc(p.ora)}</div>` : ''}</div>
      ${pill}
    </div>
    ${p.opzioni.length > 1 ? `<div class="seg seg-piccolo" style="margin-top:10px">${p.opzioni.map((o, i) => `<button data-az="opz" data-id="${esc(p.id)}" data-i="${i}" class="${i === oi ? 'on' : ''}">${etichettaOpzione(i).replace('Opzione ', '')}</button>`).join('')}</div>` : ''}
    ${opz.voci.length ? `<ul class="voci">${opz.voci.map(v => `<li>${esc(v)}</li>`).join('')}</ul>` : p.fuoriPiano ? '<p class="ter piccolo" style="margin-top:6px">Pasto non più nel piano attuale.</p>' : ''}
    ${p.note ? `<p class="nota" style="margin-top:6px">${esc(p.note)}</p>` : ''}
    <div class="stati">
      <button class="ok-s ${s === 'ok' ? 'on' : ''}" data-az="stato" data-id="${esc(p.id)}" data-s="ok" aria-pressed="${s === 'ok'}">${ICONE.ok}Fatto</button>
      <button class="mod-s ${s === 'mod' ? 'on' : ''}" data-az="stato" data-id="${esc(p.id)}" data-s="mod" aria-pressed="${s === 'mod'}">${ICONE.matita}Modificato</button>
      <button class="no-s ${s === 'no' ? 'on' : ''}" data-az="stato" data-id="${esc(p.id)}" data-s="no" aria-pressed="${s === 'no'}">${ICONE.x}Saltato</button>
    </div>
    ${s === 'mod' || s === 'no' ? `<textarea data-nota="${esc(p.id)}" rows="2" placeholder="${s === 'mod' ? 'Cosa hai cambiato? es. pizza al posto della pasta' : 'Perché? (facoltativo)'}">${esc(p.reg?.nota || '')}</textarea>` : ''}
  </div>`;
}

function cardSettimana(d) {
  const lun = lunediDi(d);
  const oggi = oggiISO();
  const celle = [];
  for (let i = 0; i < 7; i++) {
    const g = addGiorni(lun, i);
    const gd = giornoDieta(g);
    const futuro = g > oggi;
    const completo = gd.tot > 0 && gd.ok + gd.mod >= gd.tot;
    const acquaOk = gd.obiettivo && gd.acqua >= gd.obiettivo;
    celle.push(`<button class="giorno ${g === d ? 'oggi' : ''} ${completo ? 'fatto' : ''}" data-az="sel-giorno" data-d="${g}" ${futuro ? 'disabled' : ''}>
      <div class="g-nome">${GIORNI_BREVI[i]}</div>
      <div class="g-num">${Number(g.slice(8))}</div>
      <div class="g-att">${futuro || !gd.tot ? '—' : `${gd.ok + gd.mod}/${gd.tot}`}</div>
      <div class="g-segno">${acquaOk ? ICONE.acqua : completo ? ICONE.ok : ''}</div>
    </button>`);
  }
  return `<div class="card"><div class="card-titolo">Settimana <span class="ter">pasti fatti · goccia = acqua ok</span></div><div class="settimana">${celle.join('')}</div></div>`;
}

function cardPiano(piano, gd) {
  if (!piano) {
    return `<div class="card avviso">
      <div class="avviso-titolo">${ICONE.dieta} Carica il tuo piano</div>
      <p class="sec piccolo">Incolla il testo della tua dieta (quella del nutrizionista, o scritta da te): LifeOS crea i pasti da spuntare ogni giorno. L'acqua puoi segnarla anche senza piano.</p>
      <div class="spazio"></div>
      <div class="gruppo-btn">
        ${inDemo() ? '' : `<button class="btn btn-acc btn-largo" data-az="piano-incluso">${ICONE.dieta} Rimetti il mio piano</button>`}
        <button class="btn ${inDemo() ? 'btn-acc' : ''}" data-az="nuovo-piano">${ICONE.incolla} Incolla il piano</button>
        <button class="btn" data-az="importa-file">${ICONE.carica} Da file</button>
      </div>
      <input type="file" id="file-dieta" accept=".txt,.json,text/plain,application/json" hidden>
    </div>`;
  }
  const nPasti = piano.schemi.map(s => s.pasti.length);
  const multi = piano.schemi.length > 1;
  return `<div class="card">
    <div class="card-titolo">Il tuo piano</div>
    <div style="font-weight:700">${esc(piano.nome || 'La mia dieta')}</div>
    <p class="sec piccolo">${multi ? `${piano.schemi.length} tipi di giornata · ` : ''}${Math.max(...nPasti)} pasti${piano.acquaObiettivoMl ? ` · acqua ${fmtLitri(piano.acquaObiettivoMl)}` : ''} · dal ${fmtGMA(piano.dataInizio)}</p>
    ${multi && gd.schema ? `<p class="ter piccolo">Questo giorno: ${esc(gd.schema.nome)}</p>` : ''}
    ${piano.note?.length ? `<ul class="voci">${piano.note.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    <div class="spazio"></div>
    <div class="gruppo-btn">
      <button class="btn" data-az="modifica-piano">${ICONE.matita} Modifica</button>
      <button class="btn" data-az="esporta-piano">${ICONE.condividi} Esporta</button>
    </div>
    <div class="riga-sp" style="margin-top:4px">
      <button class="btn-link" data-az="importa-file">Sostituisci da file</button>
      <button class="btn-link btn-pericolo" data-az="elimina-piano">Elimina piano</button>
    </div>
    <input type="file" id="file-dieta" accept=".txt,.json,text/plain,application/json" hidden>
    <p class="nota">LifeOS segna solo cosa era previsto e cosa hai fatto: niente calorie né consigli.</p>
  </div>`;
}

// ---------- Fogli ----------
export function foglioPiano(app, testoIniziale, { nuovo = false } = {}) {
  const piano = pianoDieta();
  const testo = testoIniziale ?? (piano ? dietaInTesto(piano) : '');
  const { el, chiudi } = apriFoglio(`
    <p class="sec piccolo">${nuovo || !piano ? 'Incolla qui il testo della tua dieta. Puoi correggerlo prima di salvare.' : 'Modifica il testo e salva. I giorni già segnati restano.'}</p>
    <div class="spazio-s"></div>
    ${navigator.clipboard?.readText ? `<button class="btn btn-piccolo btn-largo" data-az="incolla-appunti">${ICONE.incolla} Incolla dagli appunti</button><div class="spazio-s"></div>` : ''}
    <textarea id="testo-piano" rows="14" class="mono" placeholder="${esc(ESEMPIO)}" autocapitalize="sentences" spellcheck="false">${esc(testo)}</textarea>
    <div id="esito-piano" class="nota" style="margin-top:6px"></div>
    ${GUIDA_FORMATO}
    <button class="btn btn-acc btn-largo" data-az="salva-piano">Salva piano</button>
  `, {
    titolo: piano && !nuovo ? 'Modifica piano' : 'Il tuo piano',
    onClick: async (e, b, chiudiFoglio) => {
      const ta = el.querySelector('#testo-piano');
      if (b.dataset.az === 'incolla-appunti') {
        try { ta.value = await navigator.clipboard.readText(); anteprima(); } catch { toast('Non riesco a leggere gli appunti: incolla a mano nel riquadro'); ta.focus(); }
      } else if (b.dataset.az === 'salva-piano') {
        const { piano: p, avvisi } = leggiPiano(ta.value);
        if (!p) { el.querySelector('#esito-piano').innerHTML = `<span class="acc">${esc(avvisi.join(' '))}</span>`; return; }
        const vecchio = pianoDieta();
        if (vecchio && !nuovo) { p.dataInizio = p.dataInizio || vecchio.dataInizio; p.creato = vecchio.creato; }
        if (nuovo && vecchio) p.dataInizio = p.dataInizio || oggiISO();
        await salvaPianoDieta(p);
        chiudiFoglio();
        toast(avvisi.length ? `Piano salvato (${avvisi.length} avvisi)` : 'Piano salvato ✓', 3000);
        app.ridisegna();
      }
    },
  });
  const ta = el.querySelector('#testo-piano');
  const anteprima = () => {
    const out = el.querySelector('#esito-piano');
    if (!ta.value.trim()) { out.textContent = ''; return; }
    const { piano: p, avvisi } = leggiPiano(ta.value);
    if (!p) { out.innerHTML = `<span class="acc">${esc(avvisi.join(' '))}</span>`; return; }
    const parti = p.schemi.map(s => `${p.schemi.length > 1 ? esc(s.nome) + ': ' : ''}${s.pasti.map(x => esc(x.nome) + (x.opzioni.length > 1 ? ` (${x.opzioni.length} opzioni)` : '')).join(', ')}`);
    out.innerHTML = `Letti: ${parti.join(' · ')}${p.acquaObiettivoMl ? ` · acqua ${fmtLitri(p.acquaObiettivoMl)}` : ''}${avvisi.length ? `<br><span class="acc">${esc(avvisi.join(' · '))}</span>` : ''}`;
  };
  ta.addEventListener('input', debounce(anteprima, 300));
  anteprima();
  return chiudi;
}

function foglioAcqua(app, d, attuale) {
  const { el } = apriFoglio(`
    <label class="campo"><span>Acqua bevuta il ${esc(fmtLungo(d))}</span>
      <div class="input-unita"><input type="text" inputmode="decimal" id="acqua-l" value="${attuale ? fmtNum(attuale / 1000, 2, { trim: true }) : ''}" placeholder="es. 2,5"><i>L</i></div>
    </label>
    <div class="spazio"></div>
    <button class="btn btn-acc btn-largo" data-az="salva-acqua">Salva</button>
  `, {
    titolo: 'Acqua',
    onClick: async (e, b, chiudi) => {
      if (b.dataset.az !== 'salva-acqua') return;
      const v = parseNum(el.querySelector('#acqua-l').value);
      if (v != null && (v < 0 || v > 15)) { toast('Scrivi i litri, es. 2,5'); return; }
      await impostaAcqua(d, v == null ? 0 : v * 1000);
      chiudi();
      app.ridisegna();
    },
  });
  setTimeout(() => el.querySelector('#acqua-l')?.focus(), 250);
}

// ---------- Vista ----------
export async function mostra(el, app, params = {}) {
  const oggi = oggiISO();
  if (params.data && params.data <= oggi) giornoSel = params.data === oggi ? null : params.data;
  if (giornoSel && giornoSel > oggi) giornoSel = null;
  const d = giornoSel || oggi;
  const piano = pianoDieta();
  const gd = giornoDieta(d);
  const titoloData = fmtLungo(d) + (diffGiorni(d, oggi) === 1 ? ' (ieri)' : '');

  el.innerHTML = `
    <div class="data-nav">
      <button class="btn-icona" data-az="giorno" data-delta="-1" aria-label="Giorno prima">${ICONE.sx}</button>
      <div class="titolo-data">${esc(titoloData.charAt(0).toUpperCase() + titoloData.slice(1))}</div>
      <button class="btn-icona" data-az="giorno" data-delta="1" aria-label="Giorno dopo" ${d === oggi ? 'disabled style="opacity:.25"' : ''}>${ICONE.dx}</button>
    </div>
    ${d !== oggi ? `<div class="discreto">${ICONE.info}<span>Stai modificando un giorno passato.</span><button class="btn-link" data-az="torna-oggi">Torna a oggi</button></div>` : ''}
    ${piano && gd.tot ? `<div class="riepilogo-dieta">
      <div><b>${gd.ok + gd.mod}/${gd.tot}</b><span>pasti fatti</span></div>
      <div><b>${gd.mod}</b><span>${gd.mod === 1 ? 'modificato' : 'modificati'}</span></div>
      <div><b>${gd.no}</b><span>${gd.no === 1 ? 'saltato' : 'saltati'}</span></div>
      <div><b>${fmtLitri(gd.acqua)}</b><span>acqua</span></div>
    </div>` : ''}
    <div class="colonne">
      ${cardAcqua(gd)}
      ${gd.pasti.map(cardPasto).join('')}
      ${piano || gd.extra ? `<div class="card">
        <div class="card-titolo">Fuori piano</div>
        <textarea id="extra" rows="2" placeholder="Cosa hai mangiato in più? es. 2 birre sabato sera">${esc(gd.extra)}</textarea>
      </div>` : ''}
      ${piano ? cardSettimana(d) : ''}
      ${cardPiano(piano, gd)}
    </div>`;

  const trovaPasto = id => gd.pasti.find(p => p.id === id);
  const salvaNota = debounce((id, v) => { const p = trovaPasto(id); if (p) notaPasto(d, p, v); }, 500);
  const salvaEx = debounce(v => salvaExtra(d, v), 500);

  el.oninput = e => {
    const t = e.target;
    if (t.dataset.nota) salvaNota(t.dataset.nota, t.value);
    else if (t.id === 'extra') salvaEx(t.value);
  };
  el.onchange = async e => {
    const t = e.target;
    if (t.dataset.nota) { const p = trovaPasto(t.dataset.nota); if (p) await notaPasto(d, p, t.value); }
    else if (t.id === 'extra') await salvaExtra(d, t.value);
    else if (t.id === 'file-dieta' && t.files[0]) {
      try {
        const testo = await t.files[0].text();
        const { piano: p, avvisi } = leggiPiano(testo);
        foglioPiano(app, p && testo.trim().startsWith('{') ? dietaInTesto(p) : testo, { nuovo: true });
        if (!p) toast(avvisi[0] || 'File non letto', 4000);
      } catch { toast('File non leggibile'); }
      t.value = '';
    }
  };

  el.onclick = async e => {
    const b = e.target.closest('[data-az]');
    if (!b) return;
    const az = b.dataset.az;
    if (az === 'giorno') {
      const nuovo = addGiorni(d, Number(b.dataset.delta));
      giornoSel = nuovo >= oggi ? null : nuovo;
      app.ridisegna();
    } else if (az === 'torna-oggi') {
      giornoSel = null; app.ridisegna();
    } else if (az === 'sel-giorno') {
      giornoSel = b.dataset.d === oggi ? null : b.dataset.d; app.ridisegna();
    } else if (az === 'stato') {
      const p = trovaPasto(b.dataset.id);
      if (!p) return;
      const s = await segnaPasto(d, p, b.dataset.s);
      await app.ridisegna();
      if (s === 'mod') el.querySelector(`[data-nota="${CSS.escape(p.id)}"]`)?.focus();
    } else if (az === 'opz') {
      const p = trovaPasto(b.dataset.id);
      if (p) { await sceglieOpzione(d, p, Number(b.dataset.i)); app.ridisegna(); }
    } else if (az === 'acqua') {
      const tot = await aggiungiAcqua(d, Number(b.dataset.ml));
      toast(`Acqua: ${fmtLitri(tot)}`, 1200);
      app.ridisegna();
    } else if (az === 'acqua-scrivi') {
      foglioAcqua(app, d, gd.acqua);
    } else if (az === 'piano-incluso') {
      if (await caricaDietaInclusa({ forza: true })) { toast('Piano rimesso ✓'); app.ridisegna(); }
      else toast('Piano non trovato: controlla la connessione e riprova');
    } else if (az === 'nuovo-piano') {
      foglioPiano(app, '', { nuovo: true });
    } else if (az === 'modifica-piano') {
      foglioPiano(app);
    } else if (az === 'importa-file') {
      el.querySelector('#file-dieta').click();
    } else if (az === 'esporta-piano') {
      const testo = dietaInTesto(piano);
      if (navigator.share) {
        try { await navigator.share({ title: 'Piano dieta LifeOS', text: testo }); } catch { /* annullato */ }
      } else {
        try { await navigator.clipboard.writeText(testo); toast('Piano copiato ✓'); } catch { toast('Copia non riuscita'); }
      }
    } else if (az === 'elimina-piano') {
      if (!confirm('Eliminare il piano dieta? I giorni già segnati restano nello storico e nei report.')) return;
      await eliminaPianoDieta();
      toast('Piano eliminato');
      app.ridisegna();
    }
  };
}

/** Per Oggi: riga compatta con pasti e acqua. */
export function cardDietaOggi(d) {
  const gd = giornoDieta(d);
  const prossimo = gd.pasti.find(p => !p.reg?.s && !p.fuoriPiano);
  const ob = gd.obiettivo;
  const perc = ob ? Math.min(100, Math.round((gd.acqua / ob) * 100)) : 0;
  return `<div class="card">
    <div class="card-titolo">Dieta <button class="btn-link" data-az="vai-dieta">Apri</button></div>
    ${gd.piano && gd.tot ? `<div class="riga-sp"><span><b>${gd.ok + gd.mod}/${gd.tot}</b> <span class="sec">pasti fatti</span>${gd.mod ? ` <span class="ter">· ${gd.mod} ${gd.mod === 1 ? 'modificato' : 'modificati'}</span>` : ''}${gd.no ? ` <span class="ter">· ${gd.no} ${gd.no === 1 ? 'saltato' : 'saltati'}</span>` : ''}</span></div>
      ${prossimo && d === oggiISO() ? `<p class="ter piccolo" style="margin-top:2px">Da segnare: ${esc(prossimo.nome)}${prossimo.ora ? ' · ' + esc(prossimo.ora) : ''}</p>` : ''}`
    : !gd.piano ? '<p class="sec piccolo">Carica il tuo piano per spuntare i pasti. L\'acqua puoi segnarla già.</p>' : ''}
    <div class="riga-sp" style="margin-top:10px"><span class="sec">Acqua <b class="num" style="color:var(--txt)">${fmtLitri(gd.acqua)}</b>${ob ? ` / ${fmtLitri(ob)}` : ''}</span></div>
    ${ob ? `<div class="barra"><div style="width:${perc}%"></div></div>` : '<div class="spazio-s"></div>'}
    <div class="acqua-btn acqua-btn-3">
      <button class="btn btn-piccolo" data-az="acqua" data-ml="250">+250 ml</button>
      <button class="btn btn-piccolo" data-az="acqua" data-ml="500">+500 ml</button>
      <button class="btn btn-piccolo" data-az="acqua" data-ml="1000">+1 L</button>
    </div>
  </div>`;
}
