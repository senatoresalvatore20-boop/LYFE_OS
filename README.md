# LifeOS

App personale per allenamento, corpo, recupero e benessere, pensata per iPhone (va bene anche su iPad).

È una **PWA**: una pagina web che si aggiunge alla schermata Home e funziona anche offline. Non ha account, server o database online: **i dati restano sul dispositivo** (IndexedDB) e si salvano con un backup JSON su iCloud Drive.

- **Guida d'uso** (Home, Comando Rapido per Apple Salute, dieta, report della settimana, backup, aggiornamenti, limiti di iOS): [GUIDA.md](GUIDA.md)
- **Tecnologia**: HTML, CSS e JavaScript senza librerie né build. Netlify pubblica la cartella `app/` così com'è.

## Cosa fa

| Sezione | Contenuto |
|---|---|
| **Oggi** | seduta del giorno, check-in in 4 tocchi (energia, umore, stress, dolori), peso, recupero da Apple Salute, spunte (kick, sparring, mobilità, corsa), settimana, avvisi |
| **Palestra** | scheda di 8 settimane con serie, RIR e recuperi per settimana; registrazione serie con "ultima volta" e doppia progressione; timer di recupero; riduzione −1/3; progressi (1RM stimato) e volume per gruppo muscolare |
| **Dieta** | il proprio piano incollato come testo (pasti, alternative, giornate diverse); per ogni pasto fatto / modificato (con cosa) / saltato; acqua con obiettivo; fuori piano. Niente calorie né consigli |
| **Corpo** | peso con media mobile a 7 giorni e variazione settimanale; circonferenze |
| **Salute** | import dal Comando Rapido; sonno, HRV, FC a riposo, passi, walking pad, con grafici e confronto con la propria media a 28 giorni |
| **Report** | report della settimana (lunedì–domenica) con riepilogo di peso, allenamento, dieta, acqua e recupero, più i dettagli; testo da copiare e incollare |
| **Impostazioni** | aggiornamento, backup, scheda e data di inizio, settimana tipo, incrementi di carico, guida del Comando Rapido, dati demo |

## Struttura

```
app/                  ← l'unica cartella pubblicata (da Netlify)
  index.html
  manifest.json       ← nome, colori e icone per la schermata Home
  sw.js               ← service worker: offline e aggiornamenti
  css/app.css
  js/
    app.js            ← avvio, navigazione, aggiornamenti
    versione.js       ← numero di versione (uguale a quello in sw.js)
    db.js, store.js   ← archivio IndexedDB, backup, unione, migrazioni
    scheda.js         ← lettura della scheda (settimane, serie, RIR)
    progressione.js   ← "ultima volta", doppia progressione, 1RM
    calcoli.js        ← medie, baseline a 28 giorni, autoregolazione
    parser-salute.js  ← lettura del testo del Comando Rapido
    dieta.js          ← piano dieta: lettura del testo, registro del giorno, riepilogo
    report.js, grafici.js, timer.js, backup.js, demo.js, guida.js, util.js
    viste/            ← una pagina per sezione
  data/scheda-2027-a.json
  data/dieta.txt            piano dieta incluso (entra da solo; se il file cambia, si aggiorna una volta)
  icons/
test/                 ← test della logica (non pubblicati)
strumenti/            ← script per versione, icone e server locale
netlify.toml          ← dice a Netlify di pubblicare solo app/
```

Non finiscono mai su GitHub (vedi `.gitignore`):

- `materiale/`: scheda PDF e note di partenza;
- `backup/`: backup JSON personali;
- `privato/`: copie personali (es. il testo della dieta).

La dieta vera **non** va in `app/`: sarebbe pubblicata. Si incolla nell'app e resta sul telefono (e nel backup).

## Provarla sul computer

Serve Python 3. Dalla cartella del progetto:

```powershell
python strumenti/server-locale.py
```

Poi apri nel browser:

- `http://localhost:8642/app/`: l'app, con il service worker attivo;
- `http://127.0.0.1:8642/app/`: l'app senza service worker, comoda mentre si modifica;
- `http://localhost:8642/test/`: i test della logica (parser del Comando Rapido, formati, scheda, progressione, autoregolazione, report).

`localhost` e `127.0.0.1` hanno archivi separati.

## Pubblicare un aggiornamento

1. Modifica i file in `app/`.
2. Alza il numero di versione: aggiorna insieme `js/versione.js` e `sw.js`, e controlla che `sw.js` metta in cache tutti i file.

   ```powershell
   powershell -ExecutionPolicy Bypass -File strumenti\nuova-versione.ps1 1.0.1
   ```

3. Prova in locale (app e test).
4. Salva e invia a GitHub:

   ```powershell
   git add -A
   git commit -m "Descrizione della modifica"
   git push
   ```

5. Netlify vede il `push` e pubblica `app/` da solo in meno di un minuto (su app.netlify.com, **Deploys**, l'ultima riga diventa **Published**).
6. Sull'iPhone compare **"Nuova versione pronta" › Aggiorna**. I dati non vengono toccati.

Se cambia il formato dei dati salvati, alza `SCHEMA_DATI` in `js/store.js` e aggiungi una funzione in `MIGRAZIONI`. La stessa migrazione viene applicata anche ai backup vecchi quando si importano.

## Prima pubblicazione: GitHub + Netlify

GitHub conserva il codice, Netlify lo pubblica a un indirizzo `https://NOME.netlify.app` da aprire su iPhone e iPad. Servono **Git per Windows** (già installato) e due account gratuiti. Non servono `gh` né Node.

### 1. Repository su GitHub (privato)

1. Su https://github.com/new:
   - **Repository name**: `LifeOS`;
   - **Private** (con Netlify il repository può restare privato: il codice non lo vede nessuno);
   - **non** aggiungere README, .gitignore o licenza;
   - **Create repository**.
2. Invia il codice (PowerShell, nella cartella del progetto):

   ```powershell
   git status
   git remote add origin https://github.com/NOMEUTENTE/LifeOS.git
   git push -u origin main
   ```

   - `git status` non deve mostrare `materiale/`, `backup/` né `privato/`.
   - Se è il primo `push` del computer si apre una finestra di accesso: scegli **Sign in with your browser** e autorizza.
   - I commit sono firmati "LifeOS", senza la tua email.

### 2. Sito su Netlify

1. Su https://app.netlify.com entra con **Sign up with GitHub** (o accedi, se hai già l'account).
2. **Add new project** (o **Add new site**) › **Import an existing project** › **GitHub**.
3. Autorizza Netlify su GitHub. Se chiede a quali repository dare accesso, scegli **Only select repositories** › `LifeOS`.
4. Scegli `LifeOS`. Le impostazioni si compilano da sole grazie a `netlify.toml`: **Publish directory** `app`, **Build command** vuoto. Tocca **Deploy**.
5. In meno di un minuto il sito è pubblicato. Per un indirizzo più facile: **Project configuration** (o **Site configuration**) › **Change project name** (o **Change site name**), es. `lifeos-mio`. Fallo **prima** di installare l'app sull'iPhone: i dati restano legati all'indirizzo.
6. Apri l'indirizzo in **Safari** su iPhone e iPad e aggiungi l'app alla Home ([GUIDA.md](GUIDA.md), sezione 1).

Da qui in poi ogni `git push` ripubblica l'app da solo.

## Formato della scheda

Una scheda è un file JSON con `formato: "lifeos-scheda"` e `formatoVersione: 1`. Il modello completo è `app/data/scheda-2027-a.json`. I campi principali:

- **identità e date**: `id`, `revisione`, `nome`, `dataInizio` (un lunedì);
- **settimane**: `settimane[]` con fase e indicazioni; `settimaneTrovaCarichi`, `settimaneScarico`, `settimanaRiferimentoScarico`;
- **contorno**: `riscaldamento`, `defaticamento`, `promemoria`;
- **sedute**: `sedute[]`, ognuna con `esercizi[]`. Ogni esercizio ha:
  - `cod` e `gruppo`; `superset` (facoltativo);
  - `prog`: se segue la doppia progressione;
  - `rip`: ripetizioni, con `{min, max, unita, lato}`;
  - `serie[8]` e `rir[8]`: un valore per settimana;
  - `rec`: recupero in secondi, `[min, max]`;
  - `varianti[]`, ognuna con `carico`, incremento `inc` e `muscolo`.

Una scheda nuova si importa da **Impostazioni › Scheda › Importa scheda** senza ripubblicare l'app. Per includerla nell'app, mettila in `app/data/`, aggiungila a `SCHEDE_INCLUSE` in `js/store.js` e all'elenco `FILE` in `sw.js`. Se modifichi una scheda già inclusa, alza il suo `revisione`.
