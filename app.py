"""Slitting Plan and Ypologismos: the two Publisheet pages in one Streamlit app."""

import json
from pathlib import Path

import streamlit as st

SHEETS = Path(__file__).parent / "sheets"

# sheet file name -> height of the page in pixels
PAGES = {"slitting-plan": 610, "praksi": 740}


@st.cache_data
def load(name: str) -> tuple[str, str]:
    """Return the sheet's title and its complete HTML page."""
    sheet = json.loads((SHEETS / f"{name}.json").read_text("utf-8"))
    css = (SHEETS / f"{name}.css").read_text("utf-8")
    table = (SHEETS / f"{name}.html").read_text("utf-8")
    engine = (SHEETS / "engine.js").read_text("utf-8")
    page = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<style>{css}</style></head>
<body class="body">
<div class="container-excel-webpage container"><h1 class="title">{sheet["title"]}</h1></div>
{table}
<script>{engine}</script>
<script>SheetEngine.mount({json.dumps(sheet["cells"])});</script>
</body></html>"""
    return sheet["title"], page


st.set_page_config(page_title="Slitting Plan & Ypologismos", page_icon="📐", layout="wide")
st.html("<style>.stMainBlockContainer {padding: 3.5rem 0.5rem 0}</style>")

sheets = {name: load(name) for name in PAGES}
tabs = st.tabs([title for title, _ in sheets.values()])
for tab, (name, (title, page)) in zip(tabs, sheets.items()):
    with tab:
        st.iframe(page, height=PAGES[name], alt=title)
