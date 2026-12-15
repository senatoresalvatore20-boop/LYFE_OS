// Storico degli esercizi, doppia progressione, 1RM stimato.

import { S } from './store.js';
import { fmtKg } from './util.js';

export const CON_KG = ['bilanciere', 'manubri', 'kettlebell', 'corpo', 'palla'];

// Epley: kg × (1 + rip/30)
export function e1rm(kg, rip) {
  if (!kg || !rip) return null;
  return kg * (1 + rip / 30);
}

export function serieOk(voce) {
  return (voce?.serie || []).filter(s => s && s.ok);
}

export function migliore1RM(voce) {
  let best = null;
  for (const s of serieOk(voce)) {
    const v = e1rm(s.kg, s.rip);
    if (v != null && (best == null || v > best)) best = v;
  }
  return best;
}

/** Prima o dopo? Confronta data e ora di inizio. */
function primaDi(a, b) {
  if (a.data !== b.data) return a.data < b.data;
  return (a.inizio || 0) < (b.inizio || 0);
}

/**
 * Storico di una variante, dal più recente. Ogni voce: { seduta, cod, voce }.
 * Se "rispettoA" è una seduta, considera solo le sedute precedenti a quella.
 */
export function storico(varId, rispettoA = null) {
  const out = [];
  for (const sed of S.sedute) {
    if (rispettoA && (sed.id === rispettoA.id || !primaDi(sed, rispettoA))) continue;
    for (const [cod, voce] of Object.entries(sed.esercizi || {})) {
      if (voce.varId === varId && serieOk(voce).length) out.push({ seduta: sed, cod, voce });
    }
  }
  return out.reverse();
}

export function ultimaVolta(varId, rispettoA = null) {
  return storico(varId, rispettoA)[0] || null;
}

/** "80×6, 80×6, 80×5" (il formato cambia con il tipo di carico) */
export function fmtSerie(v, serie, rip = null) {
  const m = rip?.unita === 'm' ? ' m' : '';
  return serie.map(s => {
    const r = s.rip ?? '—';
    switch (v.carico) {
      case 'nessuno': return `${r}${m}`;
      case 'altezza': return `${s.kg != null ? fmtKg(s.kg) + ' cm' : '—'}×${r}`;
      case 'corpo': return s.kg ? `+${fmtKg(s.kg)}×${r}${m}` : `${r}${m}`;
      default: return `${s.kg != null ? fmtKg(s.kg) : '—'}×${r}${m}`;
    }
  }).join(', ');
}

function valuta(voce, slot) {
  const ok = serieOk(voce);
  const previste = voce.previste ?? ok.length;
  const ripMax = voce.ripMax ?? slot.rip.max;
  const tutte = ok.length > 0 && ok.length >= previste && ok.every(s => (s.rip ?? 0) >= ripMax);
  const rirNoto = voce.rirReale != null;
  const rirOk = !rirNoto || voce.rirMin == null || voce.rirReale >= voce.rirMin;
  return { ok, tutte, rirOk, rirNoto, ripMax, fisso: slot.rip.min === slot.rip.max };
}

export function incremento(v, imp) {
  const x = imp.incrementi?.[v.id];
  return x != null ? x : (v.inc || 0);
}

/**
 * Suggerimento di progressione per una variante in una settimana.
 * Restituisce { tipo: 'su'|'uguale'|'info'|'scarico'|'nessuno', testo, base: [{kg, rip}] }
 * dove "base" sono i valori proposti serie per serie.
 */
export function suggerimento({ scheda, slot, v, settimana, corrente = null, inc = 0, rirOggi = null }) {
  const ult = ultimaVolta(v.id, corrente);
  const baseDa = voce => serieOk(voce).map(s => ({ kg: s.kg, rip: s.rip }));
  const scarico = (scheda.settimaneScarico || []).includes(settimana);
  const trova = (scheda.settimaneTrovaCarichi || []).includes(settimana);

  if (scarico) {
    const rif = scheda.settimanaRiferimentoScarico || settimana - 1;
    const s7 = storico(v.id, corrente).find(x => x.seduta.schedaId === scheda.id && x.seduta.settimana === rif) || ult;
    return {
      tipo: 'scarico',
      testo: `Scarico: stessi carichi della settimana ${rif}, RIR 4.`,
      base: s7 ? baseDa(s7.voce) : [],
      ult,
    };
  }
  if (!slot.prog) {
    return {
      tipo: 'info',
      testo: slot.gruppo === 'Pliometria' ? 'Niente progressione di carico: conta la qualità.' : 'Qualità e controllo, niente progressione di carico.',
      base: ult ? baseDa(ult.voce) : [],
      ult,
    };
  }
  if (trova) {
    return { tipo: 'info', testo: 'Trova i carichi: parti facile e sali di serie in serie.', base: ult ? baseDa(ult.voce) : [], ult };
  }
  if (!ult) {
    return { tipo: 'nessuno', testo: rirOggi != null ? `Nessun dato: scegli un carico da RIR ${rirOggi}.` : 'Nessun dato: scegli un carico adatto.', base: [], ult };
  }

  const val = valuta(ult.voce, slot);
  const base = baseDa(ult.voce);
  const haKg = CON_KG.includes(v.carico) && inc > 0;
  const kgMax = Math.max(0, ...val.ok.map(s => s.kg || 0));

  if (slot.rip.unita === 'm') {
    return { tipo: 'info', testo: `Se tutte le serie erano pulite (busto verticale), prova +${fmtKg(inc)} kg.`, base, ult };
  }
  if (val.tutte && val.rirOk) {
    if (val.fisso && !val.rirNoto) {
      return {
        tipo: 'info',
        testo: `Ripetizioni tutte fatte: se il RIR era almeno ${ult.voce.rirMin ?? '—'}, sali di ${fmtKg(inc)} kg. Segna il RIR reale per un suggerimento preciso.`,
        base, ult,
      };
    }
    if (haKg) {
      const nuovo = kgMax + inc;
      const testo = v.carico === 'corpo'
        ? `Sali: +${fmtKg(inc)} kg di zavorra (→ ${fmtKg(nuovo)} kg). Hai chiuso tutte le serie a ${val.ripMax}.`
        : `Sali: +${fmtKg(inc)} kg → ${fmtKg(nuovo)} kg. Hai chiuso tutte le serie a ${val.ripMax}.`;
      return { tipo: 'su', testo, base: base.map(s => ({ kg: nuovo, rip: s.rip })), inc, ult };
    }
    return { tipo: 'su', testo: 'Range chiuso: rendilo più difficile (angolo, tempo o variante).', base, ult };
  }
  if (val.tutte && !val.rirOk) {
    return { tipo: 'uguale', testo: `RIR reale ${ult.voce.rirReale}, sotto il previsto (${ult.voce.rirMin}): ripeti il carico.`, base, ult };
  }
  return { tipo: 'uguale', testo: `Stesso carico: punta a ${val.ripMax} su tutte le serie.`, base, ult };
}

/** È pronto a salire? (usato nel report: guarda l'ultima seduta della variante) */
export function prontoASalire(slot, v, imp) {
  if (!slot.prog || slot.rip.unita === 'm') return null;
  const ult = ultimaVolta(v.id);
  if (!ult) return null;
  const val = valuta(ult.voce, slot);
  if (!val.tutte || !val.rirOk || (val.fisso && !val.rirNoto)) return null;
  const inc = incremento(v, imp);
  if (!CON_KG.includes(v.carico) || inc <= 0) return null;
  return { inc, ult };
}

/** Valori proposti per la serie i (0-based) di una voce non ancora confermata. */
export function proposta(voce, i, sugg, slot, v) {
  const s = voce.serie[i];
  if (s && (s.kg != null || s.rip != null)) return { kg: s.kg ?? null, rip: s.rip ?? null };
  const prec = i > 0 ? voce.serie[i - 1] : null;
  if (prec && prec.ok) return { kg: prec.kg ?? null, rip: prec.rip ?? null };
  const b = sugg.base[i] || sugg.base[sugg.base.length - 1];
  if (b) return { kg: b.kg ?? null, rip: b.rip ?? slot.rip.max };
  const kg = (v.carico === 'corpo') ? 0 : null;
  return { kg, rip: slot.rip.max };
}

/** Serie fatte e previste in una seduta. */
export function conteggioSerie(sed) {
  let fatte = 0, previste = 0;
  for (const voce of Object.values(sed.esercizi || {})) {
    fatte += serieOk(voce).length;
    previste += voce.previste || 0;
  }
  return { fatte, previste };
}

/** Serie per punto del grafico di un esercizio. */
export function puntiEsercizio(varId) {
  const out = [];
  for (const { seduta, voce } of storico(varId).reverse()) {
    const ok = serieOk(voce);
    out.push({
      data: seduta.data,
      settimana: seduta.settimana,
      e1rm: migliore1RM(voce),
      kgMax: ok.length ? Math.max(...ok.map(s => s.kg || 0)) : null,
      ripTot: ok.reduce((a, s) => a + (s.rip || 0), 0),
      serie: ok,
      rirReale: voce.rirReale,
    });
  }
  return out;
}
