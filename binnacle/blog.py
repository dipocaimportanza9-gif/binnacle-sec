"""Blog: legge la sezione "Biblioteca > Articoli" dell'Archivio (Google Doc dell'utente, esportato in Markdown)
e scrive data/blog.json per la pagina Blog del sito.

Formato di ogni voce nell'Archivio (come scritto in testa alla sezione Biblioteca):
  [Titolo](link al documento) — Autore · Tipo · Data · [Fonte originale](url) · [altro](url)
  *↳ descrizione*
Titolo 1 = sezione (si legge solo "Articoli"), Titolo 2 = argomento.

Sul sito vanno solo titolo, autore, tipo, data, descrizione e i link pubblici (blog, YouTube, LinkedIn...):
i documenti e i file del Drive sono privati e non vengono pubblicati.

Uso: python3 binnacle/blog.py <archivio.md> [data/blog.json]
"""
import json, os, re, sys, datetime

MESI = {m: i + 1 for i, m in enumerate(['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'])}
TIPI = {'Riflessione', 'Intervista', 'Articolo', 'Post', 'Lettera', 'Video', 'Podcast', 'Report', 'Libro'}
PRIVATI = ('docs.google.com', 'drive.google.com')
LINK = re.compile(r'\[([^\]]+)\]\(([^)\s]+)\)')


def data_iso(s):
    """'nov 2026' -> '2026-11', '2025' -> '2025'; altrimenti None."""
    m = re.fullmatch(r'([a-z]{3})\s+(\d{4})', s.strip().lower())
    if m and m.group(1) in MESI: return '%s-%02d' % (m.group(2), MESI[m.group(1)])
    return s.strip() if re.fullmatch(r'\d{4}', s.strip()) else None


def pubblico(u):
    h = re.sub(r'^https?://', '', u).split('/')[0].lower()
    return not any(h == p or h.endswith('.' + p) for p in PRIVATI)


def leggi(testo):
    voci, sez, arg, ult = [], None, None, None
    for riga in testo.splitlines():
        r = riga.strip().replace('\\&', '&').replace('\\_', '_')
        if r.startswith('# '): sez = r[2:].strip(); continue
        if r.startswith('## '): arg = r[3:].strip(); continue
        if sez != 'Articoli' or not r: continue
        if r.startswith('*↳') and ult is not None:
            ult['descrizione'] = r.strip('*').lstrip('↳').strip(); continue
        m = re.match(r'\[([^\]]+)\]\([^)]+\)\s+—\s+(.*)$', r)
        if not m: continue
        titolo, resto = m.group(1).strip(), m.group(2)
        pezzi = [p.strip() for p in re.split(r'\s+·\s+', LINK.sub('\x00', resto))]
        link = [(a.strip(), u) for a, u in LINK.findall(resto)]
        testa = [p for p in pezzi if not p.startswith('\x00')]
        i = next((k for k, p in enumerate(testa) if p in TIPI), None)
        autore = ' · '.join(testa[:i] if i is not None else testa[:1])
        tipo = testa[i] if i is not None else None
        dt = next((data_iso(p) for p in testa[(i or 0) + 1:] if data_iso(p)), None)
        ult = {'titolo': titolo, 'autore': autore, 'tipo': tipo, 'data': dt, 'argomento': arg,
               'link': [{'testo': a, 'url': u} for a, u in link if pubblico(u)], 'descrizione': ''}
        voci.append(ult)
    for k, v in enumerate(voci):
        v['id'] = re.sub(r'[^a-z0-9]+', '-', v['titolo'].lower().encode('ascii', 'ignore').decode()).strip('-')[:60] or 'voce-%d' % k
    return voci


def main(src, out):
    voci = leggi(open(src, encoding='utf-8').read())
    voci.sort(key=lambda v: v['data'] or '', reverse=True)   # le piu' recenti prima; senza data in fondo
    json.dump({'aggiornato': datetime.date.today().isoformat(), 'voci': voci}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(voci), 'voci,', sum(1 for v in voci if v['link']), 'con link pubblico ->', out)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'blog.json'))
