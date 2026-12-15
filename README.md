# LifeOS

App personale per allenamento, corpo, recupero e benessere, pensata per iPhone (va bene anche su iPad).

È una **PWA**: una pagina web che si aggiunge alla schermata Home e funziona anche offline. Non ha account, server o database online: **i dati restano sul dispositivo** (IndexedDB) e si salvano con un backup JSON su iCloud Drive.

- **Guida d'uso** (Home, Comando Rapido per Apple Salute, backup, aggiornamenti, limiti di iOS): [GUIDA.md](GUIDA.md)
- **Tecnologia**: HTML, CSS e JavaScript senza librerie né build. Si pubblica la cartella `app/` così com'è.

## Cosa fa

| Sezione | Contenuto |
|---|---|
| **Oggi** | seduta del giorno, check-in in 4 tocchi (energia, umore, stress, dolori), peso, recupero da Apple Salute, spunte (kick, sparring, mobilità, corsa), settimana, avvisi |
| **Palestra** | scheda di 8 settimane con serie, RIR e recuperi per settimana; registrazione serie con "ultima volta" e doppia progressione; timer di recupero; riduzione −1/3; progressi (1RM stimato) e volume per gruppo muscolare |
| **Corpo** | peso con media mobile a 7 giorni e variazione settimanale; circonferenze |
| **Salute** | import dal Comando Rapido; sonno, HRV, FC a riposo, passi, walking pad, con grafici e confronto con la propria media a 28 giorni |
| **Report** | testo pronto da incollare a Claude per analisi e modifiche alla scheda |
| **Impostazioni** | aggiornamento, backup, scheda e data di inizio, settimana tipo, incrementi di carico, guida del Comando Rapido, dati demo |

## Struttura

```
app/                  ← l'unica cartella pubblicata su GitHub Pages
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
    report.js, grafici.js, timer.js, backup.js, demo.js, guida.js, util.js
    viste/            ← una pagina per sezione
  data/scheda-2027-a.json
  icons/
test/                 ← test della logica (non pubblicati)
strumenti/            ← script per versione, icone e server locale
.github/workflows/pages.yml
```

Non finiscono mai su GitHub (vedi `.gitignore`):

- `materiale/`: scheda PDF e note di partenza;
- `backup/`: backup JSON personali.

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

5. Su GitHub, scheda **Actions**: il workflow **Pubblica LifeOS** pubblica `app/` in circa un minuto.
6. Sull'iPhone compare **"Nuova versione pronta" › Aggiorna**. I dati non vengono toccati.

Se cambia il formato dei dati salvati, alza `SCHEMA_DATI` in `js/store.js` e aggiungi una funzione in `MIGRAZIONI`. La stessa migrazione viene applicata anche ai backup vecchi quando si importano.

## Prima pubblicazione su GitHub

Serve **Git per Windows** (già installato). Non servono `gh` né Node.

1. **Crea l'account** su https://github.com/signup e conferma l'email. Il nome utente finirà nell'indirizzo dell'app: `https://NOMEUTENTE.github.io/lifeos/`.
2. **Email privata**: su GitHub vai in **Settings › Emails**.
   - Attiva **Keep my email addresses private** e **Block command line pushes that expose my email**.
   - Copia l'indirizzo `…@users.noreply.github.com` che compare lì.
3. **Firma dei commit** (PowerShell, nella cartella del progetto):

   ```powershell
   git config user.name "NOMEUTENTE"
   git config user.email "NUMERO+NOMEUTENTE@users.noreply.github.com"
   git commit --amend --reset-author --no-edit
   ```

4. **Crea il repository** su https://github.com/new:
   - nome `lifeos`, **Public** (con un account gratuito GitHub Pages richiede un repository pubblico);
   - **non** aggiungere README, .gitignore o licenza;
   - **Create repository**.

   Pubblico vuol dire che il codice è visibile a tutti. I tuoi dati no: restano sul telefono.
5. **Attiva Pages**: nel repository vai in **Settings › Pages › Build and deployment › Source** e scegli **GitHub Actions**.
6. **Invia il codice**:

   ```powershell
   git status
   git remote add origin https://github.com/NOMEUTENTE/lifeos.git
   git push -u origin main
   ```

   - `git status` non deve mostrare `materiale/` né `backup/`.
   - Al primo `push` si apre una finestra di accesso: scegli **Sign in with your browser** e autorizza.
7. **Controlla la pubblicazione**: scheda **Actions** › **Pubblica LifeOS** deve diventare verde. Se è partita prima del punto 5 ed è rossa, apri l'esecuzione e usa **Re-run all jobs**.
8. **Apri l'app**: `https://NOMEUTENTE.github.io/lifeos/` in Safari sull'iPhone, poi aggiungila alla Home ([GUIDA.md](GUIDA.md), sezione 1).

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
