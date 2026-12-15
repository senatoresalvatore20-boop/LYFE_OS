# Guida di LifeOS

Come installare LifeOS su iPhone e iPad, collegarlo ad Apple Salute con un Comando Rapido, fare i backup su iCloud e aggiornarlo. In fondo trovi i limiti di iOS da conoscere.

---

## 1. Aggiungere LifeOS alla schermata Home

### iPhone

1. Apri **Safari** (deve essere Safari, non Chrome) e vai all'indirizzo dell'app, per esempio `https://NOMEUTENTE.github.io/lifeos/`.
2. Tocca **Condividi** (il quadrato con la freccia in su) nella barra in basso.
3. Scorri e tocca **Aggiungi alla schermata Home**.
4. Lascia il nome "LifeOS" e tocca **Aggiungi**.

### iPad

1. Apri l'indirizzo in **Safari**.
2. Tocca **Condividi** in alto a destra, accanto alla barra degli indirizzi.
3. Tocca **Aggiungi alla schermata Home**, poi **Aggiungi**.

### Da sapere subito

- **Apri LifeOS sempre dall'icona sulla Home.** L'app sulla Home e la stessa pagina aperta in Safari hanno **due archivi separati**: i dati inseriti in uno non compaiono nell'altro.
- iPhone e iPad **non si sincronizzano** tra loro. Per spostare i dati usa il backup (sezione 3).
- Al primo avvio controlla **Impostazioni › App**: "Aperta dalla Home" deve dire **sì**.
- Puoi provare l'app con **Impostazioni › Dati demo**. I dati di prova stanno in un archivio separato e si cancellano con "Esci e cancella".

---

## 2. Comando Rapido "LifeOS Salute"

Una pagina web non può leggere Apple Salute. Il Comando Rapido fa da ponte:

1. legge i valori di Salute;
2. li scrive in un testo;
3. lo copia negli appunti e ti avvisa.

Poi apri LifeOS e tocchi **Incolla da Salute**. La stessa guida è dentro l'app, in **Impostazioni › Comando Rapido**.

Nomi delle azioni riferiti a **iOS 18 in italiano**: tra una versione e l'altra possono cambiare un po'. Se non trovi un'azione, cerca la parola chiave (es. "campioni", "statistiche", "appunti").

### 2.1 Crea il comando

1. Apri l'app **Comandi** › scheda **Comandi** › **+** in alto a destra.
2. Tocca il nome in alto e chiamalo **LifeOS Salute**.
3. Per ogni passo qui sotto: tocca **Cerca azioni**, scrivi il nome dell'azione e aggiungila. Le variabili si creano con **Imposta variabile**.

### 2.2 Data di oggi

1. **Data**: lascia "Data corrente".
2. **Formatta data** › Formato data: **Personalizzato** › stringa `yyyy-MM-dd`.
3. **Imposta variabile** › nome `Data`.

### 2.3 Sonno della notte

Prima serve un punto di partenza, **ieri alle 18:00**. Tutto il sonno iniziato dopo quell'ora è la notte appena passata, più eventuali sonnellini di oggi.

1. **Data** › tocca "Data corrente" e scrivi `18:00` (cioè oggi alle 18:00).
2. **Regola data** › **Sottrai** `1` **giorni** (cioè ieri alle 18:00).
3. **Imposta variabile** › `InizioNotte`.
4. **Trova campioni di Salute** con questi filtri:
   - **Tipo** è **Analisi del sonno**
   - **Data di inizio** è dopo **InizioNotte**
   - **Valore** non è **A letto**
   - **Valore** non è **Sveglio**

   Così sommi solo le fasi Core, Profondo e REM.
5. **Ottieni dettagli dei campioni di Salute** › **Durata**.
6. **Calcola statistiche** › **Somma**.
7. **Imposta variabile** › `Sonno`.

La durata può uscire in ore, minuti o secondi: LifeOS riconosce l'unità da solo.

### 2.4 HRV media delle ultime 24 ore

1. **Trova campioni di Salute**:
   - **Tipo** è **Variabilità della frequenza cardiaca**
   - **Data di inizio** è **nell'ultimo 1 giorno**
2. **Ottieni dettagli dei campioni di Salute** › **Valore**.
3. **Calcola statistiche** › **Media**.
4. **Imposta variabile** › `HRV`.

### 2.5 Frequenza cardiaca a riposo

1. **Trova campioni di Salute**:
   - **Tipo** è **Frequenza cardiaca a riposo**
   - **Ordina per**: Data di inizio, dal più recente
   - **Limite**: attivo, **1**
2. **Ottieni dettagli dei campioni di Salute** › **Valore**.
3. **Imposta variabile** › `FCR`.

### 2.6 Passi di oggi, senza contarli due volte

1. **Trova campioni di Salute**:
   - **Tipo** è **Passi**
   - **Data di inizio** è **oggi**
   - **Raggruppa per**: **Giorno**
2. **Ottieni dettagli dei campioni di Salute** › **Valore**.
3. **Calcola statistiche** › **Somma**.
4. **Imposta variabile** › `Passi`.

Con "Raggruppa per Giorno" Salute unisce iPhone e Watch come fa nella sua app, senza contare due volte gli stessi passi. Il comando gira la sera, quindi prende i passi di **oggi**. Se poi cammini ancora, rieseguilo prima di dormire: i valori si aggiornano.

### 2.7 Minuti di walking pad

1. **Chiedi input** › tipo **Numero**, domanda "Minuti di walking pad oggi?", risposta predefinita `0`.
2. **Imposta variabile** › `Walking`.

### 2.8 Testo, appunti, avviso

1. **Testo**: scrivi esattamente il modello qui sotto. Al posto delle parentesi inserisci le variabili: tocca il punto giusto e scegli la variabile dalla barra sopra la tastiera. `spo2` e `resp` restano vuoti.

   ```
   LIFEOS-SALUTE
   data: [Data]
   sonno: [Sonno]
   hrv: [HRV]
   fcr: [FCR]
   passi: [Passi]
   walking: [Walking]
   spo2:
   resp:
   ```

2. **Copia negli appunti** (il Testo).
3. **Mostra notifica** › "Dati copiati: apri LifeOS e tocca Incolla da Salute".

Il comando **non apre LifeOS da solo**. Aprendo un link, iOS userebbe Safari, che ha un archivio separato dall'app sulla Home. Apri tu LifeOS dalla Home.

### 2.9 Automazione serale

1. App Comandi › scheda **Automazione** › **+** › **Ora del giorno**.
2. Ora **22:30**, **Ogni giorno**.
3. Scegli **Esegui dopo conferma**. Non "Esegui subito": il comando ti fa una domanda, quindi deve partire con te davanti.
4. **Avanti** › scegli **LifeOS Salute**.

Alle 22:30 arriva una notifica. Toccala, rispondi alla domanda sul walking pad, poi apri LifeOS e tocca **Incolla da Salute**. iOS chiede un tocco in più su **Incolla** per dare il permesso: è normale.

### 2.10 Sulla Home o sul tasto Azione

- **Icona sulla Home**: in Comandi tieni premuto il comando › **Condividi** › **Aggiungi alla schermata Home**.
- **Tasto Azione dell'iPhone** (15 Pro e successivi): Impostazioni › **Tasto Azione** › scorri fino a **Comando rapido** › scegli LifeOS Salute.
- **Apple Watch Ultra**: il suo tasto Azione può avviare un comando, ma il comando gira sull'orologio, che non condivide gli appunti con l'iPhone. Per questo comando non funziona.

### 2.11 Prima verifica

La prima volta eseguilo a mano e confronta l'anteprima in LifeOS con l'app Salute:

- il **sonno** deve corrispondere, più o meno, a Salute › Sonno della notte;
- i **passi** devono corrispondere a Salute › Passi di oggi.

Se qualcosa non torna:

- **Sonno doppio**: un'altra app scrive il sonno in Salute. Aggiungi il filtro **Origine** contiene **Watch**.
- **"A letto" non c'è**: il valore può comparire con un nome simile ("Nel letto"); sceglilo dall'elenco che ti propone Comandi.
- **Turni o letto prima delle 18**: cambia l'ora del punto di partenza (passo 2.3).
- **Sonno 0**: capita se una notte non hai l'orologio. LifeOS ignora il valore invece di salvarlo.

---

## 3. Backup, importazione ed esportazione

I dati di LifeOS stanno **solo sul dispositivo**, nell'archivio dell'app. Safari può cancellare i dati dei siti che non usi per settimane. L'app sulla Home è più protetta, ma **la vera garanzia è il backup su iCloud**.

### Fare un backup (almeno una volta a settimana)

1. LifeOS › **Impostazioni** (ingranaggio) › **Backup** › **Esporta**.
2. Nel foglio di condivisione scegli **Salva su File**.
3. Vai in **iCloud Drive**. La prima volta crea la cartella **LifeOS**: tocca l'icona della cartella con il **+**.
4. Apri la cartella **LifeOS** e tocca **Salva**.

Il file si chiama `lifeos-backup-AAAA-MM-GG.json`. In Oggi compare un promemoria se l'ultimo backup ha più di 7 giorni.

### Ripristinare o importare un backup

1. **Impostazioni › Backup › Importa** › scegli il file da iCloud Drive › LifeOS.
2. LifeOS mostra un'anteprima: quante sedute, pesate, check-in e giorni con dati Salute contiene il file, e di quale periodo.
3. Scegli come importare:
   - **Unisci ai dati attuali**: aggiunge ciò che manca. Se lo stesso giorno o la stessa seduta esistono in tutti e due, vince la modifica più recente.
   - **Sostituisci tutto**: cancella i dati attuali e mette quelli del backup. Prima LifeOS salva da solo una **copia automatica** dello stato attuale (Impostazioni › Backup › Copie automatiche).

### Passare a un iPhone o iPad nuovo

1. Sul vecchio: **Esporta** su iCloud Drive › LifeOS.
2. Sul nuovo: aggiungi LifeOS alla Home (sezione 1), poi **Importa** › **Sostituisci tutto**.

### Esportare un report per Claude

1. **Report** › scegli il periodo (7, 14, 28 giorni o date) e le sezioni.
2. **Genera report** › **Copia** (o **Condividi**).
3. Incollalo nella chat con Claude e chiedi di analizzarlo.

---

## 4. Aggiornare l'app

### Sul telefono

Quando esce una nuova versione, in alto compare **"Nuova versione di LifeOS pronta" › Aggiorna**. In alternativa: **Impostazioni › Cerca aggiornamenti**. L'aggiornamento cambia solo l'app: **i dati restano dove sono**. Prima di un aggiornamento importante fai comunque un backup.

### Una nuova scheda (es. il blocco B)

Ci sono due strade:

1. **Senza ripubblicare l'app.** Chiedi a Claude di trasformare la nuova scheda in un file JSON nel formato di LifeOS (`formato: "lifeos-scheda"`). Salvalo in iCloud Drive, poi **Impostazioni › Scheda › Importa scheda**: LifeOS chiede se attivarla subito. Le schede vecchie restano nello **Storico schede**, con le loro sedute.
2. **Inclusa nell'app.** Chiedi a Claude, in questo progetto, di aggiungere la scheda in `app/data/` e pubblicare una nuova versione. Al prossimo "Aggiorna" la trovi già dentro.

La **data di inizio** della scheda si cambia in **Impostazioni › Scheda**.

---

## 5. Limiti di iOS da conoscere

- **Niente vibrazione.** Safari su iPhone non permette alle pagine web di far vibrare il telefono.
- **Suono del timer e tasto silenzioso.** Con il silenzioso attivo il beep non si sente: guarda la barra del timer. Il suono non interrompe la musica.
- **Timer in background.** Se blocchi lo schermo o cambi app, il timer non suona. Quando torni il tempo è giusto, perché viene ricalcolato. Durante la seduta LifeOS prova a tenere lo schermo acceso; serve un iOS recente.
- **Apple Salute non è leggibile da una pagina web.** Per questo serve il Comando Rapido, e serve il tocco su "Incolla".
- **Il Comando Rapido non può aprire l'app della Home.** Aprirebbe Safari, che ha un archivio separato.
- **Niente sincronizzazione.** iPhone e iPad hanno archivi separati; si passa dal backup.
- **Safari può cancellare i dati** di siti poco usati. L'app sulla Home è più protetta (in Impostazioni vedi "Archivio protetto"), ma il backup su iCloud resta l'unica garanzia.
- **Niente notifiche programmate dall'app.** Il promemoria serale arriva dall'automazione di Comandi, non da LifeOS.
- **Apple Watch.** LifeOS non ha un'app per l'orologio, e il tasto Azione del Watch Ultra non può passare dati all'iPhone.
