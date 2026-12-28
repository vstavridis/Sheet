# Slitting Plan & Ypologismos

One Streamlit app with the two sheets that were published on Publisheet
(`vstavridis/slitting-plan` and `vstavridis/praksi`), one per tab.

Click a cell to edit it. Enter, Tab or clicking elsewhere saves it, and the
results recalculate straight away. Reloading the page restores the starting values.
Decimals work with a comma or a dot: `140,5` and `140.5` are the same. (Publisheet
read `140,5` as `140`.) A single comma is always a decimal, so `1,234` is 1.234.

## Notes, Print and Slack (Slitting Plan)

Under the sheet there is a notes box, a **Print** button (opens the browser's print
window) and a **Slack** button, which posts a picture of the sheet and its notes to the
channel chosen beside it. Notes, like the numbers, are cleared when the page reloads.

Slack needs these secrets (on Streamlit: app **Settings > Secrets**; on your computer:
`.streamlit/secrets.toml`, which git ignores). Never put a real token in the repository.

```toml
[slack]
bot_token = "..."
channel = "communication"
SLACK_QUOTE_CHANNEL = "Printer"
SLACK_BOT_TOKEN = "..."
```

`bot_token` posts to `channel`, and `SLACK_BOT_TOKEN` posts to `SLACK_QUOTE_CHANNEL`.
Each bot needs the permissions `files:write` and `channels:read` (plus `groups:read` for
private channels) and must be invited to its channel with `/invite`.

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
- `sheets/index.html`, `sheets/tools.js`, `sheets/tools.css`: notes, Print and Slack buttons
- `slack_share.py`: sends the picture to Slack
- `tests/`: `node --test tests/engine.test.js` replays 210 edits recorded on the live
  Publisheet pages; `python -m pytest` checks the Slack part
