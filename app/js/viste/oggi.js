// Oggi: seduta del giorno, check-in, peso, recupero, settimana, attività.

import { S, giorno, aggiornaGiorno, schedaAttiva, impostazioni } from '../store.js';
import {
  oggiISO, addGiorni, lunediDi, fmtLungo, fmtGM, fmtNum, parseNum, giorniFa, diffGiorni,
  esc, ICONE, toast, debounce, GIORNI_BREVI, giornoSett,
} from '../util.js';
import { ATTIVITA, settimanaDi, durata, infoSettimana, attivitaPrevista, prossimaSeduta, sedutaDef } from '../scheda.js';
import { conteggioSerie, serieOk } from '../progressione.js';
import { autoregolazione, MESSAGGI_AVVISO, baseline, campo, mediaMobile } from '../calcoli.js';
import { esportaBackup } from '../backup.js';
import { incollaDaSalute } from './salute.js';
import { cardDietaOggi } from './dieta.js';
import { aggiungiAcqua, fmtLitri } from '../dieta.js';

export const titolo = 'Oggi';
let giornoSel = null;

const VOCI_CHECKIN = [
  { k: 'energia', nome: 'Energia', basso: 'bassa', alto: 'alta' },
  { k: 'umore', nome: 'Umore', basso: 'giù', alto: 'ottimo' },
  { k: 'stress', nome: 'Stress', basso: 'basso', alto: 'alto' },
  { k: 'dolori', nome: 'Dolori', basso: 'nessuno', alto: 'forti' },
];

const SPUNTE = [
  { k: 'kick', nome: 'Kick' },
  { k: 'sparring', nome: 'Sparring' },
  { k: 'mobilita', nome: 'Mobilità' },
  { k: 'corsa', nome: 'Corsa' },
];

function sedutaPesiDel(iso) {
  return S.sedute.filter(s => s.data === iso && Object.values(s.esercizi || {}).some(v => serieOk(v).length));
}

function ultimoPeso(primaDi) {
  const date = [...S.giorni.keys()].filter(d => d <= primaDi).sort().reverse();
  for (const d of date) { const p = S.giorni.get(d).peso; if (p != null) return { data: d, v: p }; }
  return null;
}

// ---------- Card ----------
function cardSeduta(d) {
  const sch = schedaAttiva();
  const imp = impostazioni();
  const att = attivitaPrevista(imp, d);
  const nota = imp.noteGiorno?.[giornoSett(d)];
  if (att !== 'A' && att !== 'B') {
    const pross = sch ? prossimaSeduta(sch, imp, addGiorni(d, 1)) : null;
    return `<div class="card">
      <div class="card-titolo">In programma</div>
      <div class="grande">${esc(ATTIVITA[att]?.nome || att)}</div>
      ${nota ? `<p class="sec piccolo" style="margin-top:4px">${esc(nota)}</p>` : ''}
      ${pross ? `<p class="ter piccolo" style="margin-top:8px">Prossimi pesi: ${esc(fmtLungo(pross.iso))} · Seduta ${pross.idSeduta}${pross.settimana >= 1 ? ` · sett. ${pross.settimana}` : ''}</p>` : ''}
    </div>`;
  }
  if (!sch) return `<div class="card"><div class="grande">Pesi · Seduta ${att}</div><p class="sec">Nessuna scheda caricata.</p></div>`;
  const n = settimanaDi(sch, d);
  const def = sedutaDef(sch, att);
  if (n < 1) {
    const tra = diffGiorni(oggiISO(), sch.dataInizio);
    return `<div class="card">
      <div class="card-titolo">Pesi · Seduta ${att}</div>
      <div class="grande">La scheda inizia ${esc(fmtLungo(sch.dataInizio))}</div>
      <p class="sec piccolo" style="margin-top:4px">${tra > 0 ? `Mancano ${tra} giorni. ` : ''}Puoi già provare la seduta: viene segnata come "pre-scheda" e serve solo come riferimento per i carichi.</p>
      <div class="spazio"></div>
      <button class="btn btn-contorno btn-largo" data-az="apri-seduta" data-n="1" data-s="${att}">Apri la seduta ${att}</button>
    </div>`;
  }
  if (n > durata(sch)) {
    return `<div class="card"><div class="card-titolo">Pesi</div><div class="grande">Scheda conclusa</div>
      <p class="sec piccolo" style="margin-top:4px">Le ${durata(sch)} settimane sono finite. Carica il blocco successivo da Impostazioni › Scheda.</p></div>`;
  }
  const info = infoSettimana(sch, n);
  const sed = S.sedute.filter(s => s.schedaId === sch.id && s.settimana === n && s.seduta === att && !s.preScheda);
  const inCorso = sed.find(s => s.stato === 'in-corso');
  const chiusa = sed.filter(s => s.stato === 'chiusa').pop();
  let azione;
  if (inCorso) {
    azione = `<button class="btn btn-acc btn-largo" data-az="apri-seduta" data-n="${n}" data-s="${att}">Continua la seduta</button>`;
  } else if (chiusa) {
    const c = conteggioSerie(chiusa);
    azione = `<div class="riga-sp"><span class="pill acc">${ICONE.ok.replace('<svg', '<svg width="14" height="14"')} Fatta · ${chiusa.durata ?? '—'} min · ${c.fatte}/${c.previste} serie</span>
      <button class="btn-link" data-az="apri-seduta" data-n="${n}" data-s="${att}">Apri</button></div>`;
  } else if (d === oggiISO()) {
    azione = `<button class="btn btn-acc btn-largo" data-az="inizia-seduta" data-n="${n}" data-s="${att}">Inizia seduta</button>`;
  } else {
    azione = `<button class="btn btn-contorno btn-largo" data-az="apri-seduta" data-n="${n}" data-s="${att}">Apri la seduta</button>`;
  }
  return `<div class="card">
    <div class="card-titolo">Pesi oggi</div>
    <div class="grande">Settimana ${n} · ${esc(info?.fase || '')} · Seduta ${att}</div>
    <p class="sec piccolo" style="margin-top:4px">${esc(info?.indicazioni || '')}</p>
    ${def?.focus ? `<p class="ter piccolo" style="margin-top:4px">${esc(def.focus)}</p>` : ''}
    <div class="spazio"></div>
    ${azione}
  </div>`;
}

function cardCheckin(d) {
  const c = giorno(d)?.checkin || {};
  const zone = [...new Set([...S.giorni.values()].map(g => g.checkin?.dove).filter(Boolean))];
  const fatto = VOCI_CHECKIN.every(v => c[v.k] != null);
  return `<div class="card" id="card-checkin">
    <div class="card-titolo">Check-in <span class="${fatto ? 'ok' : 'ter'}">${fatto ? 'fatto ✓' : '1 tocco per voce'}</span></div>
    ${VOCI_CHECKIN.map(v => `
      <div class="riga-scala">
        <div class="nome">${v.nome}</div>
        <div class="scala" role="group" aria-label="${v.nome}">
          ${[1, 2, 3, 4, 5].map(i => `<button data-az="ci" data-k="${v.k}" data-v="${i}" class="${c[v.k] === i ? 'sel' : ''}" aria-pressed="${c[v.k] === i}">${i}</button>`).join('')}
        </div>
      </div>
      <div class="legenda"><span>1 ${v.basso}</span><span>5 ${v.alto}</span></div>`).join('')}
    ${c.dolori >= 3 ? `
      <label class="campo"><span>Dove?</span>
        <input type="text" data-campo="dove" value="${esc(c.dove || '')}" placeholder="es. ginocchio dx" list="zone-dolori" autocomplete="off" enterkeyhint="done">
      </label>
      <datalist id="zone-dolori">${zone.map(z => `<option value="${esc(z)}">`).join('')}</datalist>
      <div class="spazio-s"></div>` : ''}
    <details class="piega" ${c.note ? 'open' : ''}>
      <summary><span class="sec piccolo">Note ${c.note ? '' : '(facoltative)'}</span></summary>
      <textarea data-campo="note" placeholder="Come stai, cosa è successo…" rows="3">${esc(c.note || '')}</textarea>
    </details>
  </div>`;
}

function cardPeso(d) {
  const g = giorno(d);
  const ult = ultimoPeso(d);
  const val = g?.peso ?? ult?.v ?? '';
  const m7 = mediaMobile('peso', d, 7);
  const salvato = g?.peso != null;
  return `<div class="card">
    <div class="card-titolo">Peso <span class="${salvato ? 'ok' : 'ter'}">${salvato ? 'salvato ✓' : 'mattina, a digiuno'}</span></div>
    <div class="peso-rapido">
      <div class="input-unita"><input type="text" inputmode="decimal" id="peso-rapido" value="${val !== '' ? fmtNum(val, 1) : ''}" placeholder="—" aria-label="Peso in kg" enterkeyhint="done"><i>kg</i></div>
      <button class="btn btn-acc" data-az="salva-peso">${salvato ? 'Aggiorna' : 'Salva'}</button>
    </div>
    <p class="ter piccolo" style="margin-top:8px">${m7 != null ? `Media 7 giorni: <b class="sec">${fmtNum(m7, 1)} kg</b>` : 'La media a 7 giorni compare dopo qualche pesata.'}${!salvato && ult ? ` · ultimo: ${fmtNum(ult.v, 1)} (${fmtGM(ult.data)})` : ''}</p>
  </div>`;
}

function metrica(nome, val, unita, conf = '') {
  return `<div class="metrica"><div class="m-nome">${nome}</div><div class="m-val">${val}${val !== '—' && unita ? `<small>${unita}</small>` : ''}</div>${conf ? `<div class="m-conf">${conf}</div>` : ''}</div>`;
}

function cardRecupero(d) {
  const s = giorno(d)?.salute || {};
  const ieri = giorno(addGiorni(d, -1))?.salute || {};
  const bh = baseline('salute.hrv', d), bf = baseline('salute.fcr', d);
  const conf = (v, b, unita) => {
    if (v == null || b.media == null || b.n < 7) return b.n < 7 ? '<span class="ter">media: servono 7 giorni</span>' : '';
    const dd = v - b.media;
    return `media ${fmtNum(b.media, 0)} · <b class="${(unita === 'ms' ? dd < 0 : dd >= 5) ? 'acc' : ''}">${fmtNum(dd, 0, { segno: true })}</b>`;
  };
  return `<div class="card">
    <div class="card-titolo">Recupero <button class="btn-link" data-az="incolla-salute">${ICONE.incolla.replace('<svg', '<svg width="16" height="16" style="display:inline;vertical-align:-3px;margin-right:4px"')}Incolla da Salute</button></div>
    <div class="recupero">
      ${metrica('Sonno stanotte', s.sonno != null ? fmtNum(s.sonno, 1) : '—', 'h', s.sonno != null && s.sonno < 6.5 ? '<span class="acc">sotto 6,5 h</span>' : '')}
      ${metrica('HRV', s.hrv != null ? fmtNum(s.hrv, 0) : '—', 'ms', conf(s.hrv, bh, 'ms'))}
      ${metrica('FC a riposo', s.fcr != null ? fmtNum(s.fcr, 0) : '—', 'bpm', conf(s.fcr, bf, 'bpm'))}
      ${metrica('Passi ieri', ieri.passi != null ? fmtNum(ieri.passi, 0, { migliaia: true }) : '—', '')}
      ${metrica('Walking pad ieri', ieri.walking != null ? fmtNum(ieri.walking, 0) : '—', 'min')}
      ${metrica('Passi oggi', s.passi != null ? fmtNum(s.passi, 0, { migliaia: true }) : '—', '')}
    </div>
    <p class="nota" style="margin-top:8px">${s.sonno == null && s.hrv == null && s.fcr == null && d === oggiISO()
      ? 'I dati di oggi arrivano con il Comando Rapido serale. Puoi anche eseguirlo ora: stasera si aggiornano.'
      : 'HRV e FC si confrontano solo con la tua media dei 28 giorni precedenti.'}</p>
  </div>`;
}

function cardAttivita(d) {
  const a = giorno(d)?.attivita || {};
  return `<div class="card">
    <div class="card-titolo">Fatto oggi</div>
    <div class="chips">
      ${SPUNTE.map(s => `<button class="chip ${a[s.k] ? 'on' : ''}" data-az="spunta" data-k="${s.k}" aria-pressed="${!!a[s.k]}">${a[s.k] ? ICONE.ok : ''}${s.nome}</button>`).join('')}
    </div>
  </div>`;
}

function cardSettimana(d) {
  const imp = impostazioni();
  const lun = lunediDi(d);
  const oggi = oggiISO();
  const celle = [];
  for (let i = 0; i < 7; i++) {
    const g = addGiorni(lun, i);
    const att = attivitaPrevista(imp, g);
    const at = giorno(g)?.attivita || {};
    let fatto = false;
    if (att === 'A' || att === 'B') fatto = sedutaPesiDel(g).length > 0;
    else if (att === 'kick') fatto = !!at.kick;
    else if (att === 'sparring') fatto = !!at.sparring;
    else if (att === 'corsa') fatto = !!at.corsa;
    const extra = att === 'riposo' && (at.kick || at.sparring || sedutaPesiDel(g).length);
    celle.push(`<div class="giorno ${g === oggi ? 'oggi' : ''} ${fatto ? 'fatto' : ''} ${att === 'riposo' ? 'riposo' : ''}">
      <div class="g-nome">${GIORNI_BREVI[i]}</div>
      <div class="g-num">${Number(g.slice(8))}</div>
      <div class="g-att">${esc(ATTIVITA[att]?.breve || att)}</div>
      <div class="g-segno">${fatto || extra ? ICONE.ok : ''}</div>
    </div>`);
  }
  return `<div class="card"><div class="card-titolo">Settimana</div><div class="settimana">${celle.join('')}</div></div>`;
}

function avvisi(d) {
  const out = [];
  const oggi = oggiISO();
  const ar = autoregolazione(d);
  if (ar.avviso) {
    out.push(`<div class="card avviso">
      <div class="avviso-titolo">${ICONE.allerta} Autoregolazione: ${ar.attivi.length} segnali su ${ar.totale}</div>
      <p style="font-weight:650">${MESSAGGI_AVVISO[ar.avviso]}</p>
      <ul class="sec piccolo" style="margin:6px 0 0;padding-left:18px">${ar.attivi.map(s => `<li>${esc(s.dettaglio)}</li>`).join('')}</ul>
    </div>`);
  }
  if (d === oggi) {
    if (giornoSett(oggi) === 6) {
      out.push(`<div class="discreto">${ICONE.report}<span>È domenica: il report della settimana è pronto</span><button class="btn-link" data-az="report-settimana">Genera</button></div>`);
    }
    const haDati = S.giorni.size > 0 || S.sedute.length > 0;
    const gg = giorniFa(S.meta.ultimoBackup);
    if (haDati && (gg == null || gg > 7)) {
      out.push(`<div class="discreto">${ICONE.scarica}<span>${gg == null ? 'Non hai ancora fatto un backup' : `Ultimo backup ${gg} giorni fa`}</span><button class="btn-link" data-az="backup">Fai backup</button></div>`);
    }
    const circ = S.circonferenze[S.circonferenze.length - 1];
    const gc = circ ? diffGiorni(circ.data, oggi) : null;
    if (circ && gc >= 14) {
      out.push(`<div class="discreto">${ICONE.corpo}<span>Circonferenze: ultima misura ${gc} giorni fa</span><button class="btn-link" data-az="vai-corpo">Misura</button></div>`);
    }
  }
  return out.join('');
}

// ---------- Vista ----------
export async function mostra(el, app) {
  const oggi = oggiISO();
  if (giornoSel && giornoSel > oggi) giornoSel = null;
  const d = giornoSel || oggi;
  const titoloData = d === oggi ? fmtLungo(d) : fmtLungo(d) + (diffGiorni(d, oggi) === 1 ? ' (ieri)' : '');

  el.innerHTML = `
    <div class="data-nav">
      <button class="btn-icona" data-az="giorno" data-delta="-1" aria-label="Giorno prima">${ICONE.sx}</button>
      <div class="titolo-data">${esc(titoloData.charAt(0).toUpperCase() + titoloData.slice(1))}</div>
      <button class="btn-icona" data-az="giorno" data-delta="1" aria-label="Giorno dopo" ${d === oggi ? 'disabled style="opacity:.25"' : ''}>${ICONE.dx}</button>
    </div>
    ${d !== oggi ? `<div class="discreto">${ICONE.info}<span>Stai modificando un giorno passato.</span><button class="btn-link" data-az="torna-oggi">Torna a oggi</button></div>` : ''}
    ${avvisi(d)}
    <div class="colonne">
      ${cardSeduta(d)}
      ${cardCheckin(d)}
      ${cardPeso(d)}
      ${cardDietaOggi(d)}
      ${cardRecupero(d)}
      ${cardAttivita(d)}
      ${cardSettimana(d)}
    </div>`;

  const salvaCampo = debounce(async (k, v) => {
    await aggiornaGiorno(d, { checkin: { [k]: v.trim() ? v.trim() : null } });
  }, 500);
  el.oninput = e => {
    const c = e.target.dataset.campo;
    if (c) salvaCampo(c, e.target.value);
  };
  // all'uscita dal campo salva subito (prima che un altro tocco ridisegni la pagina)
  el.onchange = async e => {
    const c = e.target.dataset.campo;
    if (c) await aggiornaGiorno(d, { checkin: { [c]: e.target.value.trim() ? e.target.value.trim() : null } });
  };
  el.onkeydown = e => {
    if (e.key === 'Enter' && e.target.id === 'peso-rapido') { e.preventDefault(); el.querySelector('[data-az="salva-peso"]').click(); }
  };

  el.onclick = async e => {
    const b = e.target.closest('[data-az]');
    if (!b) return;
    const az = b.dataset.az;
    if (az === 'ci') {
      const k = b.dataset.k, v = Number(b.dataset.v);
      const att = giorno(d)?.checkin?.[k];
      await aggiornaGiorno(d, { checkin: { [k]: att === v ? null : v } });
      await app.ridisegna();
    } else if (az === 'salva-peso') {
      const v = parseNum(el.querySelector('#peso-rapido').value);
      if (v == null || v < 30 || v > 250) { toast('Scrivi un peso valido (es. 89,6)'); return; }
      await aggiornaGiorno(d, { peso: Math.round(v * 10) / 10 });
      toast(`Peso salvato: ${fmtNum(v, 1)} kg`);
      await app.ridisegna();
    } else if (az === 'spunta') {
      const k = b.dataset.k;
      const att = giorno(d)?.attivita?.[k];
      await aggiornaGiorno(d, { attivita: { [k]: att ? null : true } });
      await app.ridisegna();
    } else if (az === 'giorno') {
      const nuovo = addGiorni(d, Number(b.dataset.delta));
      giornoSel = nuovo >= oggi ? null : nuovo;
      await app.ridisegna();
    } else if (az === 'torna-oggi') {
      giornoSel = null;
      await app.ridisegna();
    } else if (az === 'inizia-seduta') {
      app.vai('palestra', { settimana: Number(b.dataset.n), seduta: b.dataset.s, avvia: true });
    } else if (az === 'apri-seduta') {
      app.vai('palestra', { settimana: Number(b.dataset.n), seduta: b.dataset.s });
    } else if (az === 'incolla-salute') {
      incollaDaSalute(app);
    } else if (az === 'backup') {
      const r = await esportaBackup();
      if (r !== 'annullato') { toast('Backup creato ✓'); app.ridisegna(); }
    } else if (az === 'vai-corpo') {
      app.vai('corpo');
    } else if (az === 'vai-dieta') {
      app.vai('dieta', { data: d });
    } else if (az === 'acqua') {
      const tot = await aggiungiAcqua(d, Number(b.dataset.ml));
      toast(`Acqua: ${fmtLitri(tot)}`, 1200);
      await app.ridisegna();
    } else if (az === 'report-settimana') {
      app.vai('report', { periodo: 'sett', genera: true });
    }
  };
}
