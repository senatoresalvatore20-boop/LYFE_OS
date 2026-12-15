// Guida del Comando Rapido (la stessa di GUIDA.md), mostrata nelle impostazioni.

export const TESTO_MODELLO = `LIFEOS-SALUTE
data: [Data]
sonno: [Sonno]
hrv: [HRV]
fcr: [FCR]
passi: [Passi]
walking: [Walking]
spo2:
resp:`;

export const GUIDA_COMANDO = `
<div class="guida">
  <p>Una pagina web non può leggere Apple Salute. Il Comando Rapido <b>LifeOS Salute</b> legge i valori, li scrive in un testo, lo copia negli appunti e ti avvisa. Poi apri LifeOS e tocchi <b>Incolla da Salute</b>.</p>

  <details class="piega"><summary>1 · Crea il comando</summary>
    <ol>
      <li>Apri l'app <b>Comandi</b> › scheda <b>Comandi</b> › <b>+</b> in alto a destra.</li>
      <li>Tocca il nome in alto e chiamalo <b>LifeOS Salute</b>.</li>
      <li>Ogni passo qui sotto: tocca <b>Cerca azioni</b>, scrivi il nome dell'azione, aggiungila. Le variabili si inseriscono con <b>Imposta variabile</b>.</li>
    </ol>
  </details>

  <details class="piega"><summary>2 · Data di oggi</summary>
    <ol>
      <li><b>Data</b> (lascia "Data corrente").</li>
      <li><b>Formatta data</b> › Formato data: <b>Personalizzato</b> › stringa <code>yyyy-MM-dd</code>.</li>
      <li><b>Imposta variabile</b> › nome <code>Data</code>.</li>
    </ol>
  </details>

  <details class="piega"><summary>3 · Sonno della notte</summary>
    <p>Prima un punto di partenza: <b>ieri alle 18:00</b>. Tutto il sonno iniziato dopo quell'ora è la notte appena passata (più eventuali sonnellini di oggi).</p>
    <ol>
      <li><b>Data</b> › tocca "Data corrente" e scrivi <code>18:00</code> (= oggi alle 18:00).</li>
      <li><b>Regola data</b> › <b>Sottrai</b> <code>1</code> <b>giorni</b> (= ieri alle 18:00).</li>
      <li><b>Imposta variabile</b> › <code>InizioNotte</code>.</li>
      <li><b>Trova campioni di Salute</b> dove:
        <ul>
          <li><b>Tipo</b> è <b>Analisi del sonno</b></li>
          <li><b>Data di inizio</b> è dopo <b>InizioNotte</b></li>
          <li><b>Valore</b> non è <b>A letto</b></li>
          <li><b>Valore</b> non è <b>Sveglio</b></li>
        </ul>
        Così sommi solo Core, Profondo e REM.</li>
      <li><b>Ottieni dettagli dei campioni di Salute</b> › dettaglio <b>Durata</b>.</li>
      <li><b>Calcola statistiche</b> › <b>Somma</b>.</li>
      <li><b>Imposta variabile</b> › <code>Sonno</code>.</li>
    </ol>
    <p>L'unità della durata può uscire in ore, minuti o secondi: LifeOS la riconosce da sola (sopra 24 = minuti, sopra 1.440 = secondi).</p>
  </details>

  <details class="piega"><summary>4 · HRV media delle ultime 24 ore</summary>
    <ol>
      <li><b>Trova campioni di Salute</b> dove <b>Tipo</b> è <b>Variabilità della frequenza cardiaca</b> e <b>Data di inizio</b> è <b>nell'ultimo 1 giorno</b>.</li>
      <li><b>Ottieni dettagli dei campioni di Salute</b> › <b>Valore</b>.</li>
      <li><b>Calcola statistiche</b> › <b>Media</b>.</li>
      <li><b>Imposta variabile</b> › <code>HRV</code>.</li>
    </ol>
  </details>

  <details class="piega"><summary>5 · Frequenza cardiaca a riposo</summary>
    <ol>
      <li><b>Trova campioni di Salute</b> dove <b>Tipo</b> è <b>Frequenza cardiaca a riposo</b>, <b>Ordina per</b> Data di inizio, <b>Ordine</b> dal più recente, <b>Limite</b> attivo a <b>1</b>.</li>
      <li><b>Ottieni dettagli dei campioni di Salute</b> › <b>Valore</b>.</li>
      <li><b>Imposta variabile</b> › <code>FCR</code>.</li>
    </ol>
  </details>

  <details class="piega"><summary>6 · Passi di oggi (senza doppio conteggio)</summary>
    <ol>
      <li><b>Trova campioni di Salute</b> dove <b>Tipo</b> è <b>Passi</b> e <b>Data di inizio</b> è <b>oggi</b>, con <b>Raggruppa per</b> <b>Giorno</b>.</li>
      <li><b>Ottieni dettagli dei campioni di Salute</b> › <b>Valore</b>.</li>
      <li><b>Calcola statistiche</b> › <b>Somma</b>.</li>
      <li><b>Imposta variabile</b> › <code>Passi</code>.</li>
    </ol>
    <p>Con "Raggruppa per Giorno" Salute unisce iPhone e Watch come fa nell'app Salute, senza contare due volte gli stessi passi. Prendo i passi di <b>oggi</b> perché il comando gira la sera: la giornata è quasi finita e tutti i dati vanno sulla stessa data. Se cammini dopo, rieseguilo prima di dormire: i valori si aggiornano.</p>
  </details>

  <details class="piega"><summary>7 · Minuti di walking pad</summary>
    <ol>
      <li><b>Chiedi input</b> › tipo <b>Numero</b>, domanda "Minuti di walking pad oggi?", risposta predefinita <code>0</code>.</li>
      <li><b>Imposta variabile</b> › <code>Walking</code>.</li>
    </ol>
  </details>

  <details class="piega"><summary>8 · Testo, appunti, avviso</summary>
    <ol>
      <li><b>Testo</b>: scrivi esattamente il modello qui sotto. Al posto delle parentesi inserisci le variabili (tocca il punto e scegli la variabile). spo2 e resp restano vuoti.</li>
    </ol>
    <pre class="codice">${TESTO_MODELLO.replace(/</g, '&lt;')}</pre>
    <ol start="2">
      <li><b>Copia negli appunti</b> (il Testo).</li>
      <li><b>Mostra notifica</b>: "Dati copiati: apri LifeOS e tocca Incolla da Salute".</li>
    </ol>
    <p>Il comando <b>non apre LifeOS da solo</b>: aprendo un link iOS userebbe Safari, che ha uno spazio dati separato dall'app sulla Home. Apri tu LifeOS dalla Home.</p>
  </details>

  <details class="piega"><summary>9 · Automazione serale</summary>
    <ol>
      <li>App Comandi › scheda <b>Automazione</b> › <b>+</b> › <b>Ora del giorno</b>.</li>
      <li>Ora <b>22:30</b>, <b>Ogni giorno</b>.</li>
      <li>Scegli <b>Esegui dopo conferma</b> (non "Esegui subito": il comando ti fa una domanda, quindi deve partire con te davanti).</li>
      <li>Avanti › scegli <b>LifeOS Salute</b>.</li>
    </ol>
    <p>Alle 22:30 arriva una notifica: toccala, rispondi alla domanda del walking pad, poi apri LifeOS e incolla.</p>
  </details>

  <details class="piega"><summary>10 · Sulla Home o sul tasto Azione</summary>
    <ul>
      <li><b>Home</b>: in Comandi tieni premuto il comando › <b>Condividi</b> › <b>Aggiungi alla schermata Home</b>.</li>
      <li><b>Tasto Azione dell'iPhone</b> (15 Pro e successivi): Impostazioni › <b>Tasto Azione</b> › scorri fino a <b>Comando rapido</b> › scegli LifeOS Salute.</li>
      <li><b>Apple Watch Ultra</b>: il tasto Azione può avviare un comando, ma gira sull'orologio, che non condivide gli appunti con l'iPhone. Per questo comando non va bene.</li>
    </ul>
  </details>

  <details class="piega"><summary>Verifica e punti delicati</summary>
    <ul>
      <li>La prima volta eseguilo a mano e controlla l'anteprima in LifeOS: <b>sonno</b> uguale (circa) a Salute › Sonno della notte, <b>passi</b> uguali a Salute › Passi di oggi.</li>
      <li>I <b>nomi delle azioni</b> possono cambiare un po' tra versioni di iOS: cerca la parola chiave (es. "campioni", "statistiche", "appunti").</li>
      <li>Se vai a letto prima delle 18 o fai turni di notte, cambia l'ora del punto di partenza del sonno.</li>
      <li>Il valore "A letto" del sonno può comparire con un nome simile ("Nel letto"): sceglilo dall'elenco che ti propone Comandi.</li>
      <li>Se il sonno risulta doppio, un'altra app scrive il sonno in Salute: aggiungi il filtro <b>Origine</b> contiene <b>Watch</b>.</li>
      <li>Se una notte non hai l'orologio, il sonno esce 0: LifeOS lo ignora invece di salvarlo.</li>
    </ul>
  </details>
</div>`;
