# Slitting Plan & Ypologismos

One Streamlit app with the two sheets that were published on Publisheet
(`vstavridis/slitting-plan` and `vstavridis/praksi`), one per tab.

Click a cell to edit it. Enter, Tab or clicking elsewhere saves it, and the
results recalculate straight away. Reloading the page restores the starting values.
Decimals work with a comma or a dot: `140,5` and `140.5` are the same. (Publisheet
read `140,5` as `140`.) A single comma is always a decimal, so `1,234` is 1.234.

## Run it on your computer

```bash
pip install -r requirements.txt
```

```bash
streamlit run app.py
```

## Put it online (Streamlit Community Cloud)

1. Sign in at https://share.streamlit.io with GitHub.
2. Choose **Create app**, then this repository and branch, with `app.py` as the main file.
3. Press **Deploy**.

## Files

- `app.py`: the Streamlit app
- `sheets/*.json`: starting values and Excel formulas; edit these to change a sheet
- `sheets/*.html`, `sheets/*.css`: the look of each sheet
- `sheets/engine.js`: calculation, number formatting and cell editing
- `tests/`: replays 210 edits recorded on the live Publisheet pages; run with
  `node --test tests/engine.test.js`
