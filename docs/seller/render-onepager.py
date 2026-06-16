#!/usr/bin/env python3
"""Render the seller one-pager: HTML → PDF (A4) + PNG (1240 px wide)."""
import io
from weasyprint import HTML

HTML_PATH = "/tmp/seller-onepager.html"
PDF_PATH  = "/tmp/ARdesign-instrukciya-prodavcu.pdf"
PNG_PATH  = "/tmp/ARdesign-instrukciya-prodavcu.png"

# PDF: native A4 via WeasyPrint's @page rules.
HTML(filename=HTML_PATH).write_pdf(PDF_PATH)
print(f"PDF: {PDF_PATH}")

# PNG: render the same HTML at a fixed presentation width. WeasyPrint draws
# at 96dpi by default; multiply by 2 for a sharp messenger-friendly image.
try:
    from weasyprint import HTML as _H
    # `write_png` was removed in modern WeasyPrint — use pdf2image fallback.
    import subprocess
    subprocess.run([
        "pdftoppm", "-r", "180", "-png", "-singlefile",
        PDF_PATH, PNG_PATH.removesuffix(".png")
    ], check=True)
    print(f"PNG: {PNG_PATH}")
except Exception as e:
    print(f"PNG fallback failed: {e}")
