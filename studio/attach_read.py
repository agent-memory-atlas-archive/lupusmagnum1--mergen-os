# -*- coding: utf-8 -*-
"""Mergen - eklenen belgelerden metin cikarma (yalniz yerel; ag cagrisi YOK).
Kullanim: python attach_read.py <dosya> [full]  -> JSON {ok, kind, text, truncated}
"full": belge soru-cevap icin tum metin (en cok 1.5 milyon karakter, 2000 sayfa); varsayilan kisa okuma 60 bin karakterdir.
Desteklenen: pdf (pypdf, BSD), docx (python-docx, MIT), xlsx (openpyxl, MIT), pptx (python-pptx, MIT).
"""
import json, os, sys

MAX = 60000
PAGES = 200


def out(o, code=0):
    sys.stdout.buffer.write(json.dumps(o, ensure_ascii=False).encode("utf-8")); sys.stdout.buffer.flush(); sys.exit(code)


def read(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == ".pdf":
        from pypdf import PdfReader
        r = PdfReader(path); parts = []
        for i, p in enumerate(r.pages[:PAGES]):
            parts.append("[sayfa %d]\n%s" % (i + 1, p.extract_text() or ""))
            if sum(len(x) for x in parts) > MAX: break
        return "\n\n".join(parts)
    if ext == ".docx":
        from docx import Document
        d = Document(path); parts = [p.text for p in d.paragraphs if p.text.strip()]
        for t in d.tables:
            for row in t.rows: parts.append(" | ".join(c.text.strip() for c in row.cells))
        return "\n".join(parts)
    if ext == ".xlsx":
        from openpyxl import load_workbook
        wb = load_workbook(path, read_only=True, data_only=True); parts = []
        for ws in wb.worksheets[:20]:
            parts.append("[sayfa: %s]" % ws.title)
            for n, row in enumerate(ws.iter_rows(values_only=True)):
                if n >= 2000: break
                parts.append(" | ".join("" if v is None else str(v) for v in row))
            if sum(len(x) for x in parts) > MAX: break
        return "\n".join(parts)
    if ext == ".pptx":
        from pptx import Presentation
        p = Presentation(path); parts = []
        for i, s in enumerate(p.slides):
            parts.append("[slayt %d]" % (i + 1))
            for sh in s.shapes:
                if sh.has_text_frame and sh.text_frame.text.strip(): parts.append(sh.text_frame.text)
        return "\n".join(parts)
    out({"ok": False, "error": "ATTACH_KIND_UNSUPPORTED"}, 2)


if __name__ == "__main__":
    try:
        if len(sys.argv) not in (2, 3) or not os.path.isfile(sys.argv[1]) or (len(sys.argv) == 3 and sys.argv[2] != "full"): out({"ok": False, "error": "ATTACH_FILE_MISSING"}, 2)
        if len(sys.argv) == 3: MAX, PAGES = 1500000, 2000
        t = read(sys.argv[1]) or ""; out({"ok": True, "text": t[:MAX], "truncated": len(t) > MAX, "chars": len(t)})
    except SystemExit: raise
    except Exception as e: out({"ok": False, "error": "ATTACH_READ_FAILED", "detail": str(e)[:160]}, 1)
