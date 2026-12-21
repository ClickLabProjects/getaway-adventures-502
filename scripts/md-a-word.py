#!/usr/bin/env python3
"""Convierte un documento Markdown sencillo (títulos, negritas, listas, tablas) a Word (.docx) y PDF.

Uso: python3 scripts/md-a-word.py docs/producto/aclaraciones-ronda-2.md [carpeta-salida]
Requiere LibreOffice (soffice). Pensado para los cuestionarios que se envían al cliente.
"""
import html, os, re, shutil, subprocess, sys, tempfile


def inline(t: str) -> str:
    t = html.escape(t, quote=False)
    t = re.sub(r'&lt;sub&gt;(.*?)&lt;/sub&gt;', r'<span style="font-size:8pt;color:#888">\1</span>', t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    t = re.sub(r'(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)', r'<i>\1</i>', t)
    t = re.sub(r'`(.+?)`', r'\1', t)
    return t.replace('Respuesta: ', '<b>Respuesta:</b> ')


def a_html(src: list[str]) -> str:
    out, lst, i = [], None, 0

    def cerrar():
        nonlocal lst
        if lst:
            out.append(f'</{lst}>')
            lst = None

    while i < len(src):
        l = src[i]
        if l.startswith('|') and i + 1 < len(src) and re.match(r'^\|[\s:|-]+\|$', src[i + 1].strip()):
            cerrar()
            filas = []
            while i < len(src) and src[i].startswith('|'):
                filas.append([c.strip() for c in src[i].strip().strip('|').split('|')])
                i += 1
            out.append('<table border="1" cellpadding="5" style="border-collapse:collapse;width:100%">')
            out.append('<tr>' + ''.join(f'<th style="background:#e8e2d6">{inline(c)}</th>' for c in filas[0]) + '</tr>')
            for f in filas[2:]:
                out.append('<tr>' + ''.join(f'<td>{inline(c) or "&nbsp;"}</td>' for c in f) + '</tr>')
            out.append('</table>')
            continue
        m = re.match(r'^(#{1,4})\s+(.*)', l)
        if m:
            cerrar()
            n = len(m.group(1))
            out.append(f'<h{n}>{inline(m.group(2))}</h{n}>')
        elif l.strip() == '---':
            cerrar()
            out.append('<hr/>')
        elif re.match(r'^\s*[-*]\s+', l):
            if lst != 'ul':
                cerrar(); out.append('<ul>'); lst = 'ul'
            out.append('<li>' + inline(re.sub(r'^\s*[-*]\s+', '', l)) + '</li>')
        elif re.match(r'^\d+\.\s+', l):
            if lst != 'ol':
                cerrar(); out.append('<ol>'); lst = 'ol'
            out.append('<li>' + inline(re.sub(r'^\d+\.\s+', '', l)) + '</li>')
        elif l.strip() == '':
            cerrar()
        else:
            prev = src[i - 1] if i > 0 else ''
            sigue = (prev.strip() != '' and not prev.startswith(('#', '|', '---'))
                     and not prev.rstrip().endswith(('.', ':', '?', '!', '**', '____')) and l[:1].islower())
            if lst and l.startswith('  '):
                out[-1] = out[-1][:-5] + ' ' + inline(l.strip()) + '</li>'
            elif sigue and out and out[-1].endswith('</p>'):
                out[-1] = out[-1][:-4] + ' ' + inline(l.strip()) + '</p>'
            else:
                cerrar()
                out.append('<p>' + inline(l) + '</p>')
        i += 1
    cerrar()
    css = ('body{font-family:Arial;font-size:11pt} h1{color:#7a3d1c} '
           'h2{color:#a3582f;border-bottom:1px solid #ccc} p{margin:4pt 0}')
    return (f'<html><head><meta charset="utf-8"><style>{css}</style></head><body>'
            + '\n'.join(out) + '</body></html>')


def main() -> None:
    entrada = sys.argv[1]
    salida = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(entrada) or '.')
    base = os.path.splitext(os.path.basename(entrada))[0]
    with tempfile.TemporaryDirectory() as tmp:
        ruta_html = os.path.join(tmp, base + '.html')
        with open(entrada, encoding='utf-8') as f, open(ruta_html, 'w', encoding='utf-8') as g:
            g.write(a_html(f.read().splitlines()))
        subprocess.run(['soffice', '--headless', '--convert-to', 'docx:MS Word 2007 XML', '--outdir', tmp, ruta_html],
                       check=True, capture_output=True)
        docx = os.path.join(tmp, base + '.docx')
        subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', salida, docx],
                       check=True, capture_output=True)
        shutil.move(docx, os.path.join(salida, base + ".docx"))
    print(os.path.join(salida, base + '.docx'))


if __name__ == '__main__':
    main()
