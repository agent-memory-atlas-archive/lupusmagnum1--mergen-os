# -*- coding: utf-8 -*-
"""Mergen - ofis belgesi uretimi (yalniz yerel; ag cagrisi YOK).
Kullanim: python office.py <cikti-dosyasi>   (JSON tanim stdin'den, UTF-8)  -> JSON {ok, kind, bytes}
Tanim: { kind: xlsx|docx|pptx|pdf, title, sheets:[{name, rows:[[...]], chart?:{type:bar|line, title}}], blocks:[{h|p|bullets|table}], slides:[{title, bullets:[...]}] }
Kutuphaneler: openpyxl (MIT), python-docx (MIT), python-pptx (MIT), reportlab (BSD).
"""
import json, os, sys


def out(o, code=0):
    sys.stdout.buffer.write(json.dumps(o, ensure_ascii=False).encode("utf-8")); sys.stdout.buffer.flush(); sys.exit(code)


def xlsx(spec, path):
    from openpyxl import Workbook
    from openpyxl.chart import BarChart, LineChart, Reference
    from openpyxl.styles import Font
    wb = Workbook(); wb.remove(wb.active)
    for i, sh in enumerate(spec.get("sheets") or [{"name": "Sayfa1", "rows": []}]):
        ws = wb.create_sheet(str(sh.get("name") or "Sayfa%d" % (i + 1))[:31]); rows = sh.get("rows") or []
        for r in rows: ws.append(list(r))
        if rows:
            for c in ws[1]: c.font = Font(bold=True)
            for col in ws.columns: ws.column_dimensions[col[0].column_letter].width = min(60, max(10, max(len(str(c.value)) if c.value is not None else 0 for c in col) + 2))
        ch = sh.get("chart")
        if ch and len(rows) > 1 and len(rows[0]) > 1:
            c = LineChart() if ch.get("type") == "line" else BarChart(); c.title = str(ch.get("title") or "")[:80]
            c.add_data(Reference(ws, min_col=2, max_col=len(rows[0]), min_row=1, max_row=len(rows)), titles_from_data=True)
            c.set_categories(Reference(ws, min_col=1, min_row=2, max_row=len(rows))); ws.add_chart(c, "%s2" % chr(ord("A") + min(len(rows[0]) + 1, 25)))
    wb.save(path)


def docx(spec, path):
    from docx import Document
    d = Document()
    if spec.get("title"): d.add_heading(str(spec["title"]), 0)
    for b in spec.get("blocks") or []:
        if "h" in b: d.add_heading(str(b["h"]), int(b.get("level", 1)))
        elif "p" in b: d.add_paragraph(str(b["p"]))
        elif "bullets" in b:
            for x in b["bullets"]: d.add_paragraph(str(x), style="List Bullet")
        elif "table" in b and b["table"]:
            rows = b["table"]; t = d.add_table(rows=len(rows), cols=max(len(r) for r in rows)); t.style = "Table Grid"
            for i, r in enumerate(rows):
                for j, v in enumerate(r): t.cell(i, j).text = "" if v is None else str(v)
    d.save(path)


def pptx(spec, path):
    from pptx import Presentation
    p = Presentation(); s = p.slides.add_slide(p.slide_layouts[0]); s.shapes.title.text = str(spec.get("title") or "")
    for sl in spec.get("slides") or []:
        s = p.slides.add_slide(p.slide_layouts[1]); s.shapes.title.text = str(sl.get("title") or ""); tf = s.placeholders[1].text_frame; bl = [str(x) for x in (sl.get("bullets") or [])]
        tf.text = bl[0] if bl else ""
        for x in bl[1:]: tf.add_paragraph().text = x
    p.save(path)


def pdf(spec, path):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.platypus import ListFlowable, ListItem, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
    from xml.sax.saxutils import escape
    font, bold = "Helvetica", "Helvetica-Bold"   # Turkce karakterler icin sistem yazi tipi (varsa)
    fdir = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")
    try:
        pdfmetrics.registerFont(TTFont("MergenSans", os.path.join(fdir, "arial.ttf"))); pdfmetrics.registerFont(TTFont("MergenSans-Bold", os.path.join(fdir, "arialbd.ttf"))); font, bold = "MergenSans", "MergenSans-Bold"
    except Exception: pass
    ss = getSampleStyleSheet(); P = ParagraphStyle("p", parent=ss["BodyText"], fontName=font, fontSize=10.5, leading=15); H = ParagraphStyle("h", parent=ss["Heading2"], fontName=bold); T = ParagraphStyle("t", parent=ss["Title"], fontName=bold)
    flow = []
    if spec.get("title"): flow += [Paragraph(escape(str(spec["title"])), T), Spacer(1, 8)]
    for b in spec.get("blocks") or []:
        if "h" in b: flow.append(Paragraph(escape(str(b["h"])), H))
        elif "p" in b: flow += [Paragraph(escape(str(b["p"])), P), Spacer(1, 6)]
        elif "bullets" in b: flow += [ListFlowable([ListItem(Paragraph(escape(str(x)), P)) for x in b["bullets"]], bulletType="bullet"), Spacer(1, 6)]
        elif "table" in b and b["table"]:
            t = Table([[Paragraph(escape("" if v is None else str(v)), P) for v in r] for r in b["table"]], repeatRows=1)
            t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey), ("BACKGROUND", (0, 0), (-1, 0), colors.whitesmoke), ("VALIGN", (0, 0), (-1, -1), "TOP")])); flow += [t, Spacer(1, 8)]
    SimpleDocTemplate(path, pagesize=A4, title=str(spec.get("title") or ""), leftMargin=48, rightMargin=48, topMargin=48, bottomMargin=48).build(flow or [Paragraph(" ", P)])
    return font


if __name__ == "__main__":
    try:
        if len(sys.argv) != 2: out({"ok": False, "error": "OFFICE_USAGE"}, 2)
        spec = json.loads(sys.stdin.buffer.read().decode("utf-8")); kind = spec.get("kind"); path = sys.argv[1]
        fn = {"xlsx": xlsx, "docx": docx, "pptx": pptx, "pdf": pdf}.get(kind)
        if not fn or not path.lower().endswith("." + str(kind)): out({"ok": False, "error": "OFFICE_KIND_INVALID"}, 2)
        extra = fn(spec, path); out({"ok": True, "kind": kind, "bytes": os.path.getsize(path), "font": extra if kind == "pdf" else None})
    except SystemExit: raise
    except Exception as e: out({"ok": False, "error": "OFFICE_FAILED", "detail": str(e)[:160]}, 1)
