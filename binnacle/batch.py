"""Binnacle - lancio su tutte le aziende: scrive web/dati.json (indice) e web/<TK>.json (dettaglio). uso: python3 batch.py quotes.json"""
import sys, os, glob, json, datetime, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run_ticker as rt, motore, autopilota, conv, modelli_extra, rendimento, periodi, montecarlo, controlli
OUT = os.environ.get('BINNACLE_OUT', os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'web'))
ESTERE = {'BABA', 'TSM'}
ANAG = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'anagrafica.json'))) if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'anagrafica.json')) else {}   # anno di quotazione (FMP)
def r2(x, n=4): return None if x is None else round(float(x), n)
def main(qf):
    Q = json.load(open(qf)); rf = conv.carica_dgs10(f'{rt.DATA}/dgs10.csv')[-1][1]
    sd_rf = montecarlo.sd_riskfree(conv.carica_dgs10(f'{rt.DATA}/dgs10.csv'))   # Monte Carlo: incertezza sul tasso privo di rischio
    os.makedirs(OUT, exist_ok=True); idx = []
    for f in sorted(glob.glob(f'{rt.DATA}/sec_*.json')):
        tk = os.path.basename(f)[4:-5]; S = json.load(open(f))
        if tk in ESTERE: continue   # emittenti esteri (20-F): niente 10-K, fuori dal perimetro
        rec = {'ticker': tk, 'nome': S.get('nome'), 'settore': S.get('sic_descrizione')}
        try: rec['per'] = periodi.periodi(S, tk)   # trimestri e ultimi 12 mesi (solo lettura, non entrano nella valutazione)
        except Exception as e: rec['per'] = None; print(tk, 'trimestri non letti:', repr(e)[:80])
        try:
            inp, av = rt.carica(tk, f'{rt.DATA}/dgs10.csv')
            o = motore.calcola(inp)
            import punteggio
            ys = inp['years']; dd = inp['dati']
            p = punteggio.punteggio(S, [dd[y].get(4) for y in ys], [dd[y].get(5) for y in ys], dd[ys[0]].get(26), o)
            rec.update(punteggio=p['score'], penalita=p['penalita'], fuori_perimetro=p['fuori_perimetro'])
            # controlli automatici sui dati (binnacle/controlli.py): ogni anno con un controllo fallito toglie un punto, al massimo 2
            try:
                Su = json.load(open(f'{rt.WORK}/sec_{tk}_unito.json'))   # storico gia' completato dalle pagine R (scritto da carica)
                cc = controlli.controlli(Su['storico'], dd, ys); rec['controlli'] = {'falliti': cc, 'anni': min(10, len(ys))}
                na = len({c['anno'] for c in cc})
                if na and rec['punteggio'] is not None:
                    rec['punteggio'] = max(0, rec['punteggio'] - min(2, na)); rec['penalita'] = rec['penalita'] + ['-%d controlli sui dati falliti in %d anni (vedi Note dai 10-K)' % (min(2, na), na)]
            except Exception as e: print(tk, 'controlli non eseguiti:', repr(e)[:80])
            ag = motore.aggregati(o)
            rec['roic10'] = r2(ag[112][0]); rec['anni'] = len(o[27])
            rec['serie'] = [{'anno': ys[i], 'nopat': r2(o[29][i], 1), 'capitale': r2(o[110][i], 1), 'reinvestimento': r2(o[111][i], 1), 'roic': r2(o[112][i]), 'anomalia': o[79][i]} for i in range(len(o[27]))]
            ymin = min(ys[:len(o[27])]) if len(o[27]) else 0
            def _ok(a):
                m = re.match(r'^(\d{4})\b', a)
                return (not m) or int(m.group(1)) >= ymin - 1
            rec['avvisi'] = list(dict.fromkeys(a for a in av if _ok(a)))[:12]; rec['segnali_testo'] = inp.get('segnali_testo', [])[:12]
            rec['anni_lista'] = ys[:len(o[27])]
            rec['storia_10_anni'] = len(o[27]) >= 10
            RIGHE = {10: 'Utile operativo', 13: 'Aliquota normalizzata', 18: 'Flusso di cassa operativo', 27: 'NOPAT', 29: 'NOPAT con R&S e marketing', 34: 'Capitale a fine anno', 35: 'Capitale a inizio anno', 41: 'Capex netto', 45: 'Variazione circolante', 48: 'Variazione leasing', 49: 'Acquisizioni (cassa)', 50: 'Cessioni di aziende', 57: 'Acquisizioni nette', 58: 'Variazione asset R&S', 60: 'Variazione del capitale', 65: 'Residuo non spiegato'}
            rec['motore'] = [{'riga': k, 'nome': n, 'v': [r2(x, 4) for x in o[k]]} for k, n in RIGHE.items()]
            SEG = {68: 'Circolante insolito', 70: 'Allarme circolante (non confermato dal rendiconto)', 71: 'Segnale business: circolante confermato', 72: 'Acquisizioni grandi', 73: 'Aliquota anomala', 74: 'Aliquota sostituita con la mediana', 75: 'Flusso di cassa libero negativo', 76: 'Capitale iniziale piccolo', 77: 'Capitale cresciuto oltre il reinvestimento', 78: 'ANOMALIA NON SPIEGATA'}
            rec['segnali'] = [{'riga': k, 'nome': n, 'v': o[k]} for k, n in SEG.items()]
            SC = [('Classico (contabile)', 81), ('Organico (senza goodwill)', 89), ('Con R&S', 97), ('Con R&S e marketing', 105), ('Organico + R&S + marketing', 113)]
            rec['scenari'] = [{'nome': n, 'nopat10': r2(ag[r][0], 1), 'capitale10': r2(ag[r + 1][0], 1), 'rein10': r2(ag[r + 2][0], 1), 'roic10': r2(ag[r + 3][0]), 'roic5': r2(ag[r + 3][1]), 'g10': r2(ag[r + 2][0] / ag[r + 1][0]) if ag[r + 1][0] > 0 else None} for n, r in SC]
            if tk in Q:
                pr, mc = Q[tk]
                v = autopilota.autopilota(o, dd, ys, tk, pr, mc / pr, rf, conv=inp['conv'])
                rec['prezzo'] = pr
                if v.get('valore_per_azione') is not None:
                    rec['valutazione'] = {k: r2(v[k]) if not isinstance(v[k], (dict, list)) else None for k in ('valore_per_azione', 'prezzo_su_valore', 'g', 'g_fondamentale', 'reinvestimento', 'roic_storico', 'roic_terminale', 'quota_terminale')}
                    if rec['valutazione']['valore_per_azione'] is not None and rec['valutazione']['valore_per_azione'] <= 0:
                        rec['valutazione'] = {'motivo': 'valore per azione negativo (%s): il modello non è affidabile per questa azienda' % r2(v['valore_per_azione'], 1)}; json.dump(rec, open(f'{OUT}/{tk}.json', 'w'), ensure_ascii=False); idx.append({k: rec.get(k) for k in ('ticker', 'nome', 'punteggio', 'roic10', 'prezzo', 'errore')} | {'valore': None, 'fuori_perimetro': bool(rec.get('fuori_perimetro'))}); continue
                    rec['valutazione']['wacc'] = r2(v['wacc']['wacc']); rec['valutazione']['avvisi'] = v['avvisi']
                    rec['autopilota'] = {'tabella': [{k: r2(x, 5) for k, x in row.items()} for row in v['tabella']], 'terminale': {k: r2(x, 5) for k, x in v['terminale'].items()},
                        'ingressi': {k: r2(v[k], 5) for k in ('ebit_base', 'debito', 'cassa', 'non_operativi', 'valore_operativo', 'pv_flussi', 'pv_terminale')} | {'minoranze': v['minoranze'], 'azioni': r2(v['azioni'], 3)},
                        'costo_capitale': {k: (r2(x, 5) if isinstance(x, float) else x) for k, x in v['wacc'].items()}}
                    ev_ = pr * v['azioni'] + (v.get('debito') or 0) - (v.get('cassa') or 0) - (v.get('non_operativi') or 0)
                    rec['rendimento'] = {k: (r2(x, 5) if isinstance(x, float) else x) for k, x in rendimento.franchise(o, dd, ys, ev_, v['wacc']['wacc'], ANAG.get(tk)).items()}
                    rec['ancora'] = modelli_extra.ancora(o, dd, ys, v['wacc']['wacc'], rf, pr, mc / pr, v['debito'], v['cassa'], v['non_operativi'], 0.0)
                    if rec['ancora']: rec['ancora'] = {k: (r2(x, 5) if isinstance(x, float) else x) for k, x in rec['ancora'].items()}
                    if rec['ancora'] and rec['ancora'].get('valore_per_azione') is not None and rec['ancora']['valore_per_azione'] <= 0:
                        rec['ancora'] = {'valore_per_azione': None, 'motivo': 'valore per azione negativo: il modello non è affidabile per questa azienda'}
                    rec['ginzu'] = {k: r2(x, 5) for k, x in modelli_extra.ginzu_default(o, dd, ys, pr, mc / pr, v['wacc']['wacc'], rf, v['debito'], v['cassa'], v['non_operativi'], 0.0).items()}
                    try: rec['mc'] = montecarlo.parametri(rec['ginzu'], o, dd, ys, sd_rf)   # Monte Carlo: incertezza delle ipotesi dalla storia dei 10-K
                    except Exception as e: print(tk, 'Monte Carlo non preparato:', repr(e)[:80])
                else: rec['valutazione'] = {'motivo': v.get('motivo')}
        except Exception as e:
            rec['errore'] = repr(e)[:120]; rec['punteggio'] = None
        try:
            rs_ = json.load(open(f'{rt.DATA}/sec_{tk}.json')).get('riesposizioni') or []
            anni_ok = set(rec.get('anni_lista') or [])
            def _rel(x): return abs(x['riesposto'] - x['originale']) / max(abs(x['originale']), 1)
            rec['riesposizioni'] = {'totale': len(rs_), 'principali': sorted(rs_, key=lambda x: -abs(x['riesposto'] - x['originale']))[:8]} if rs_ else None
        except Exception: rec['riesposizioni'] = None
        json.dump(rec, open(f'{OUT}/{tk}.json', 'w'), ensure_ascii=False)
        idx.append({k: rec.get(k) for k in ('ticker', 'nome', 'punteggio', 'roic10', 'prezzo', 'errore')} | {'valore': (rec.get('valutazione') or {}).get('valore_per_azione'), 'fuori_perimetro': bool(rec.get('fuori_perimetro'))})
    json.dump({'aggiornato': datetime.date.today().isoformat(), 'prezzi_del': (re.search(r'(\d{4}-\d{2}-\d{2})', os.path.basename(sys.argv[1])) or [None, None])[1], 'aziende': idx}, open(f'{OUT}/dati.json', 'w'), ensure_ascii=False)
    print(len(idx), 'aziende')
if __name__ == '__main__': main(sys.argv[1])
