"""Slitting Plan and Ypologismos: the two Publisheet pages in one Streamlit app."""

import json
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

import slack_share

SHEETS = Path(__file__).parent / "sheets"

# The Slitting Plan page (sheets/index.html) can send its picture back to Python.
slitting_page = components.declare_component("slitting_plan", path=SHEETS)


@st.cache_data
def load(name: str) -> dict:
    """Return a sheet's title, cells, styles and table."""
    sheet = json.loads((SHEETS / f"{name}.json").read_text("utf-8"))
    sheet["css"] = (SHEETS / f"{name}.css").read_text("utf-8")
    sheet["table"] = (SHEETS / f"{name}.html").read_text("utf-8")
    return sheet


def show_slitting_plan(sheet: dict) -> None:
    request = slitting_page(
        **sheet,
        channels=list(slack_share.channels()),
        result=st.session_state.get("slack_result"),
        key="slitting-plan",
        default=None,
    )
    # The page keeps its last request, so send each one only once.
    if request and request["id"] != st.session_state.get("slack_done"):
        st.session_state.slack_done = request["id"]
        result = slack_share.send(request["image"], request["channel"], sheet["title"])
        st.session_state.slack_result = {"id": request["id"], **result}
        st.rerun()


def show_ypologismos(sheet: dict) -> None:
    engine = (SHEETS / "engine.js").read_text("utf-8")
    page = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<style>{sheet["css"]}</style></head>
<body class="body">
<div class="container-excel-webpage container"><h1 class="title">{sheet["title"]}</h1></div>
{sheet["table"]}
<script>{engine}</script>
<script>SheetEngine.mount({json.dumps(sheet["cells"])});</script>
</body></html>"""
    st.iframe(page, height=740, alt=sheet["title"])


st.set_page_config(page_title="Slitting Plan & Ypologismos", page_icon="📐", layout="wide")
st.html("<style>.stMainBlockContainer {padding: 3.5rem 0.5rem 0}</style>")

slitting, ypologismos = load("slitting-plan"), load("praksi")
tabs = st.tabs([slitting["title"], ypologismos["title"]])
with tabs[0]:
    show_slitting_plan(slitting)
with tabs[1]:
    show_ypologismos(ypologismos)
