// Impostazioni: aggiornamento, backup, scheda, piano dieta, settimana tipo, incrementi, guida, dati.

import {
  S, impostazioni, salvaImpostazioni, schedaAttiva, salvaScheda, eliminaScheda,
  sostituisciTutto, unisci, elencoCopie, eliminaCopie, cancellaTutto,
} from '../store.js';
import { inDemo } from '../db.js';
import { esc, ICONE, toast, apriFoglio, fmtGMA, giorniFa, fmtOra, isoValida, fmtKg, parseNum, GIORNI, oggiISO } from '../util.js';
import { ATTIVITA } from '../scheda.js';
import { esportaBackup, leggiBackup, anteprima, leggiScheda } from '../backup.js';
import { attivaDemo, esciDemo } from '../demo.js';
import { VERSIONE } from '../versione.js';
import { GUIDA_COMANDO } from '../guida.js';
import { cardPiano, azionePiano, fileDieta } from './dieta.js';

export const titolo = 'Impostazioni';

function quando(ts) {
  if (!ts) return 'mai';
  const g = giorniFa(ts);
  const d = new Date(ts);
  const data = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  return `${data} alle ${fmtOra(ts)}${g === 0 ? ' (oggi)' : g === 1 ? ' (ieri)' : ` (${g} giorni fa)`}`;
}

async function stimaSpazio() {
  try {
    const e = await navigator.storage.estimate();
    return e.usage != null ? `${(e.usage / 1024 / 1024).toFixed(1).replace('.', ',')} MB usati` : '';
  } catch { return ''; }
}

export async function mostra(el, app, params = {}) {
  const imp = impostazioni();
  const sch = schedaAttiva();
  const copie = await elencoCopie();
  const spazio = await stimaSpazio();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  const varianti = [];
  if (sch) for (const sed of sch.sedute) for (const slot of sed.esercizi) for (const v of slot.varianti) {
    if (['bilanciere', 'manubri', 'kettlebell', 'corpo', 'palla'].includes(v.carico) && slot.prog) varianti.push({ sed: sed.id, cod: slot.cod, v });
  }

  el.innerHTML = `
    <div class="colonne">
    <div class="card">
      <div class="card-titolo">App</div>
      <div class="lista-riga"><span>Versione</span><b>${VERSIONE}</b></div>
      <div class="lista-riga"><span>Aperta dalla Home</span><span class="${standalone ? 'ok' : 'ter'}">${standalone ? 'sì' : 'no (sei nel browser)'}</span></div>
      <div class="lista-riga"><span>Archivio protetto</span><span class="${app.persistente ? 'ok' : 'ter'}">${app.persistente ? 'sì' : app.persistente === false ? 'non concesso' : '—'}</span></div>
      ${spazio ? `<div class="lista-riga"><span>Spazio</span><span class="ter">${spazio}</span></div>` : ''}
      <div class="spazio"></div>
      <button class="btn btn-largo" data-az="aggiorna">${ICONE.aggiorna} Cerca aggiornamenti</button>
      <p class="nota" style="margin-top:8px">L'aggiornamento scarica la nuova versione dell'app e ricarica. I tuoi dati stanno in un archivio separato e non vengono toccati.</p>
    </div>

    <div class="card">
      <div class="card-titolo">Backup</div>
      <div class="lista-riga"><span>Ultimo backup</span><span class="${giorniFa(S.meta.ultimoBackup) > 7 || !S.meta.ultimoBackup ? 'acc' : 'sec'}">${quando(S.meta.ultimoBackup)}</span></div>
      <div class="spazio"></div>
      <div class="gruppo-btn">
        <button class="btn btn-acc" data-az="esporta">${ICONE.scarica} Esporta</button>
        <button class="btn" data-az="importa">${ICONE.carica} Importa</button>
      </div>
      <input type="file" id="file-backup" accept=".json,application/json" hidden>
      <p class="nota" style="margin-top:10px"><b class="sec">Salvalo in File › iCloud Drive › LifeOS</b> dal foglio di condivisione. I dati di LifeOS stanno solo su questo dispositivo: Safari può cancellare i dati dei siti che non usi per settimane. L'app aggiunta alla Home è più protetta, ma <b class="sec">la vera garanzia è il backup su iCloud</b>. Fallo almeno una volta a settimana.</p>
      ${copie.length ? `<details class="piega" style="margin-top:6px"><summary><span class="sec piccolo">Copie automatiche (${copie.length})</span></summary>
        <p class="nota">LifeOS ne crea una prima di "Sostituisci tutto" e di "Cancella tutti i dati". Restano solo su questo dispositivo.</p>
        ${copie.map(c => `<div class="lista-riga"><span class="piccolo">${esc(quando(c.ts))}<br><span class="ter">${esc(c.motivo)}</span></span><button class="btn-link" data-az="ripristina" data-id="${c.id}">Ripristina</button></div>`).join('')}
        <button class="btn-link btn-pericolo" data-az="elimina-copie">Elimina le copie</button>
      </details>` : ''}
    </div>

    <div class="card">
      <div class="card-titolo">Scheda</div>
      ${sch ? `<div style="font-weight:650">${esc(sch.nome)}</div><p class="ter piccolo">${esc(sch.descrizione || '')}</p>
      <div class="spazio-s"></div>
      <label class="campo"><span>Inizio della scheda (lunedì della settimana 1)</span><input type="date" id="data-inizio" value="${sch.dataInizio}"></label>` : '<p class="sec">Nessuna scheda.</p>'}
      <div class="spazio"></div>
      <button class="btn btn-largo" data-az="importa-scheda">${ICONE.carica} Importa scheda (JSON)</button>
      <input type="file" id="file-scheda" accept=".json,application/json" hidden>
      ${S.schede.length > 1 ? `<details class="piega" style="margin-top:6px"><summary><span class="sec piccolo">Storico schede (${S.schede.length})</span></summary>
        ${S.schede.map(s => `<div class="lista-riga"><span class="piccolo"><b>${esc(s.nome)}</b><br><span class="ter">${esc(s.id)}</span></span>
          ${s.id === imp.schedaAttiva ? '<span class="pill acc">attiva</span>' : `<span class="riga"><button class="btn-link" data-az="attiva-scheda" data-id="${esc(s.id)}">Attiva</button>${s.inclusa ? '' : `<button class="btn-icona" data-az="elimina-scheda" data-id="${esc(s.id)}" aria-label="Elimina scheda">${ICONE.cestino}</button>`}</span>`}</div>`).join('')}
      </details>` : ''}
    </div>

    ${cardPiano()}

    <div class="card">
      <div class="card-titolo">Settimana tipo</div>
      ${GIORNI.map((g, i) => `<div class="lista-riga"><span>${g}</span><select data-giorno="${i}" style="width:170px">
        ${Object.entries(ATTIVITA).map(([k, a]) => `<option value="${k}" ${imp.settimanaTipo[i] === k ? 'selected' : ''}>${esc(a.nome)}</option>`).join('')}
      </select></div>`).join('')}
      <p class="nota" style="margin-top:8px">Decide la seduta del giorno in Oggi e le attività previste nel report.</p>
    </div>

    <details class="card piega">
      <summary><span>Incrementi di carico</span></summary>
      <p class="nota">Quanto sale il carico quando chiudi tutte le serie al massimo del range. Vuoto = valore della scheda.</p>
      ${varianti.map(({ sed, cod, v }) => `<div class="lista-riga"><span class="piccolo"><span class="cod" style="margin-right:6px">${sed}·${cod}</span>${esc(v.breve)}</span>
        <div class="input-unita" style="width:110px"><input type="text" inputmode="decimal" data-inc="${v.id}" value="${imp.incrementi[v.id] != null ? fmtKg(imp.incrementi[v.id]) : ''}" placeholder="${fmtKg(v.inc)}"><i>kg</i></div></div>`).join('')}
    </details>

    <div class="card">
      <div class="card-titolo">Timer di recupero</div>
      <button class="check ${imp.suonoTimer ? 'on' : ''}" data-az="suono"><span class="box">${ICONE.ok}</span><span>Suono alla fine del recupero</span></button>
      <p class="nota">Su iPhone il suono non esce con il silenzioso attivo e una pagina web non può far vibrare il telefono: tieni d'occhio la barra del timer.</p>
    </div>

    <details class="card piega" id="sez-comando" ${params.sezione === 'comando' ? 'open' : ''}>
      <summary><span>Comando Rapido "LifeOS Salute"</span></summary>
      ${GUIDA_COMANDO}
    </details>

    <div class="card">
      <div class="card-titolo">Dati demo</div>
      ${inDemo()
        ? `<p class="sec piccolo">Stai usando dati di prova, separati da quelli veri.</p><div class="spazio-s"></div><button class="btn btn-largo" data-az="esci-demo">Esci dalla demo e cancella i dati di prova</button>`
        : `<p class="sec piccolo">Apre LifeOS con 2 mesi di dati inventati, in un archivio separato: i tuoi dati non vengono toccati. Si cancella con un tocco.</p><div class="spazio-s"></div><button class="btn btn-largo" data-az="demo">Prova con dati demo</button>`}
    </div>

    <div class="card">
      <div class="card-titolo">Zona pericolosa</div>
      <button class="btn btn-contorno btn-pericolo btn-largo" data-az="cancella">${ICONE.cestino} Cancella tutti i dati</button>
      <p class="nota" style="margin-top:8px">Doppia conferma. Prima viene salvata una copia automatica.</p>
    </div>
    </div>
    <p class="nota centro" style="margin-top:10px">LifeOS ${VERSIONE} · i dati restano su questo dispositivo</p>`;

  if (params.sezione) setTimeout(() => el.querySelector(`#sez-${params.sezione}`)?.scrollIntoView({ block: 'start' }), 50);

  el.onclick = async e => {
    const b = e.target.closest('[data-az]');
    if (!b) return;
    const az = b.dataset.az;
    if (await azionePiano(app, el, az)) return;
    if (az === 'aggiorna') {
      b.disabled = true;
      b.innerHTML = `${ICONE.aggiorna} Controllo…`;
      try {
        const r = await app.cercaAggiornamento();
        if (r === 'ultima') toast(`Hai già l'ultima versione (${VERSIONE})`);
        else if (r === 'nessun-sw') toast('Aggiornamento automatico non disponibile qui: ricarica la pagina');
        else toast('Aggiorno…');
      } catch {
        toast('Nessuna connessione: riprova quando sei online');
      }
      b.disabled = false;
      b.innerHTML = `${ICONE.aggiorna} Cerca aggiornamenti`;
    } else if (az === 'esporta') {
      const r = await esportaBackup();
      if (r === 'condiviso') toast('Backup pronto ✓');
      else if (r === 'scaricato') toast('Backup scaricato ✓');
      if (r !== 'annullato') app.ridisegna();
    } else if (az === 'importa') {
      el.querySelector('#file-backup').click();
    } else if (az === 'importa-scheda') {
      el.querySelector('#file-scheda').click();
    } else if (az === 'ripristina') {
      const c = copie.find(x => x.id === b.dataset.id);
      if (!c || !confirm(`Ripristinare la copia del ${quando(c.ts)}? I dati attuali vengono sostituiti (prima ne salvo una copia).`)) return;
      await sostituisciTutto(c.backup.dati);
      toast('Copia ripristinata ✓');
      app.ridisegna();
    } else if (az === 'elimina-copie') {
      if (!confirm('Eliminare tutte le copie automatiche?')) return;
      await eliminaCopie();
      app.ridisegna();
    } else if (az === 'attiva-scheda') {
      await salvaImpostazioni({ schedaAttiva: b.dataset.id });
      toast('Scheda attivata');
      app.ridisegna();
    } else if (az === 'elimina-scheda') {
      const usata = S.sedute.some(s => s.schedaId === b.dataset.id);
      if (!confirm(usata ? 'Questa scheda ha sedute registrate: le sedute restano, ma senza la scheda non potrai aprirle bene. Eliminarla?' : 'Eliminare questa scheda?')) return;
      await eliminaScheda(b.dataset.id);
      app.ridisegna();
    } else if (az === 'suono') {
      await salvaImpostazioni({ suonoTimer: !impostazioni().suonoTimer });
      app.ridisegna();
    } else if (az === 'demo') {
      if (confirm('Aprire LifeOS con i dati demo? I tuoi dati restano dove sono.')) attivaDemo();
    } else if (az === 'esci-demo') {
      esciDemo();
    } else if (az === 'cancella') {
      if (!confirm('Cancellare TUTTI i dati di LifeOS su questo dispositivo?')) return;
      if (!confirm('Sicuro? Sedute, pesate, check-in e dati di salute spariranno. Resta solo una copia automatica (in Backup › Copie automatiche).')) return;
      await cancellaTutto();
      toast('Dati cancellati');
      app.ridisegna();
    }
  };

  el.onchange = async e => {
    const t = e.target;
    if (t.id === 'file-dieta') { await fileDieta(app, t); return; }
    if (t.id === 'data-inizio' && sch) {
      if (!isoValida(t.value)) return;
      const d = new Date(t.value + 'T12:00:00');
      if (d.getDay() !== 1 && !confirm('La data scelta non è un lunedì. La settimana 1 partirà comunque da quel giorno. Confermi?')) { t.value = sch.dataInizio; return; }
      await salvaImpostazioni({ dateInizio: { ...impostazioni().dateInizio, [sch.id]: t.value } });
      toast('Data di inizio aggiornata');
    } else if (t.dataset.giorno != null) {
      const st = [...impostazioni().settimanaTipo];
      st[Number(t.dataset.giorno)] = t.value;
      await salvaImpostazioni({ settimanaTipo: st });
      toast('Settimana tipo aggiornata');
    } else if (t.dataset.inc) {
      const v = parseNum(t.value);
      const inc = { ...impostazioni().incrementi };
      if (t.value.trim() === '') delete inc[t.dataset.inc];
      else if (v == null || v < 0 || v > 50) { toast('Incremento non valido'); return; }
      else inc[t.dataset.inc] = v;
      await salvaImpostazioni({ incrementi: inc });
      toast('Incremento salvato');
    } else if (t.id === 'file-backup' && t.files[0]) {
      try {
        const { info, dati } = await leggiBackup(t.files[0]);
        foglioImport(app, info, dati);
      } catch (err) {
        toast(err.message, 4000);
      }
      t.value = '';
    } else if (t.id === 'file-scheda' && t.files[0]) {
      try {
        const s = await leggiScheda(t.files[0]);
        const esiste = S.schede.some(x => x.id === s.id);
        if (esiste && !confirm(`Esiste già una scheda con id "${s.id}". Sostituirla?`)) { t.value = ''; return; }
        await salvaScheda({ ...s, inclusa: false, aggiunta: Date.now() });
        if (confirm(`Scheda "${s.nome}" importata. Vuoi attivarla ora (inizio ${fmtGMA(s.dataInizio)})?`)) {
          await salvaImpostazioni({ schedaAttiva: s.id });
        }
        toast('Scheda importata ✓');
        app.ridisegna();
      } catch (err) {
        toast(err.message, 5000);
      }
      t.value = '';
    }
  };
}

function foglioImport(app, info, dati) {
  const a = anteprima(dati);
  apriFoglio(`
    <p class="sec piccolo">Backup del ${info.creato ? esc(quando(new Date(info.creato).getTime())) : '—'} · versione ${esc(info.versioneApp || '—')}</p>
    <div class="spazio-s"></div>
    <div class="lista-riga"><span>Sedute</span><b>${a.sedute}</b></div>
    <div class="lista-riga"><span>Pesate</span><b>${a.pesate}</b></div>
    <div class="lista-riga"><span>Check-in</span><b>${a.checkin}</b></div>
    <div class="lista-riga"><span>Giorni con dati Salute</span><b>${a.salute}</b></div>
    <div class="lista-riga"><span>Giorni con dieta e acqua</span><b>${a.dieta}${a.pianoDieta ? ' · con piano' : ''}</b></div>
    <div class="lista-riga"><span>Misure circonferenze</span><b>${a.circonferenze}</b></div>
    <div class="lista-riga"><span>Periodo</span><b>${a.da ? `${fmtGMA(a.da)} → ${fmtGMA(a.a)}` : '—'}</b></div>
    <div class="spazio"></div>
    <button class="btn btn-acc btn-largo" data-az="unisci">Unisci ai dati attuali</button>
    <p class="nota" style="margin:6px 0 12px">Aggiunge ciò che manca. Se lo stesso giorno o la stessa seduta esistono in tutti e due, vince la modifica più recente.</p>
    <button class="btn btn-contorno btn-pericolo btn-largo" data-az="sostituisci">Sostituisci tutto</button>
    <p class="nota" style="margin-top:6px">Cancella i dati attuali e mette quelli del backup. Prima LifeOS salva in automatico una copia dello stato attuale.</p>
  `, {
    titolo: 'Importa backup',
    onClick: async (e, b, chiudi) => {
      if (b.dataset.az === 'unisci') {
        const c = await unisci(dati);
        chiudi();
        toast(`Uniti: ${c.giorni} giorni, ${c.sedute} sedute, ${c.circonferenze} misure`, 3500);
        app.ridisegna();
      } else if (b.dataset.az === 'sostituisci') {
        if (!confirm('Sostituire tutti i dati attuali con quelli del backup? (Prima salvo una copia automatica.)')) return;
        await sostituisciTutto(dati);
        chiudi();
        toast('Dati sostituiti ✓');
        app.ridisegna();
      }
    },
  });
}
