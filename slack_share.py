"""Post a picture of the sheet to Slack, using the [slack] section of the secrets."""

import base64
import re

import streamlit as st
from slack_sdk import WebClient
from slack_sdk.errors import SlackApiError

PNG_PREFIX = "data:image/png;base64,"
MAX_BYTES = 10_000_000

HELP = {
    "invalid_auth": "Slack did not accept the bot token. Check it in the app's secrets.",
    "not_authed": "The Slack bot token is empty. Add it in the app's secrets.",
    "account_inactive": "This Slack bot token was switched off. Create a new one.",
    "token_revoked": "This Slack bot token was switched off. Create a new one.",
    "not_in_channel": "The bot is not in #{channel}. In that channel, type /invite and the bot's name.",
    "channel_not_found": "The bot cannot see #{channel}. Check the name, or invite the bot if it is private.",
    "missing_scope": "The Slack bot needs one more permission: {needed}. Add it and reinstall the bot.",
}


def channels() -> dict[str, str]:
    """Return {channel name: bot token} for each channel in the secrets."""
    try:
        secrets = st.secrets.to_dict()
    except FileNotFoundError:
        return {}
    # Works whether the SLACK_* names are inside [slack] or above it.
    cfg = {**secrets, **secrets.get("slack", {})}
    tokens = cfg.get("bot_token"), cfg.get("SLACK_BOT_TOKEN")
    found = {}
    for name, token in (
        (cfg.get("channel"), tokens[0] or tokens[1]),
        (cfg.get("SLACK_QUOTE_CHANNEL"), tokens[1] or tokens[0]),
    ):
        if name and token:
            found.setdefault(name.lstrip("#"), token)
    return found


def channel_id(client: WebClient, name: str) -> str:
    """Slack uploads need a channel's ID, so look the name up."""
    if re.fullmatch(r"[CG][A-Z0-9]{8,}", name):
        return name

    def search(types: str) -> str | None:
        for page in client.conversations_list(types=types, exclude_archived=True, limit=200):
            for channel in page["channels"]:
                if channel["name"] == name.lower():
                    return channel["id"]
        return None

    found = search("public_channel")
    if not found:
        try:
            found = search("private_channel")
        except SlackApiError as error:
            if error.response["error"] != "missing_scope":
                raise
    if not found:
        raise SlackApiError("channel not found", {"error": "channel_not_found"})
    return found


def send(image: str, name: str, title: str) -> dict:
    """Post the PNG data URL to the channel. Returns {"ok": ..., "text": ...}."""
    token = channels().get(name)
    if not token:
        return {"ok": False, "text": "Slack is not set up yet. Add the [slack] section to the app's secrets."}
    if not image.startswith(PNG_PREFIX) or len(image) > MAX_BYTES:
        return {"ok": False, "text": "The picture could not be made. Try again."}
    client = WebClient(token=token)
    try:
        client.files_upload_v2(
            channel=channel_id(client, name),
            content=base64.b64decode(image[len(PNG_PREFIX):]),
            filename="slitting-plan.png",
            title=title,
            initial_comment=title,
        )
    except SlackApiError as error:
        code = error.response["error"]
        text = HELP.get(code, "Slack refused the picture ({code}).")
        needed = error.response.get("needed") or "files:write"
        return {"ok": False, "text": text.format(channel=name, needed=needed, code=code)}
    except Exception:  # network trouble: show it on the page instead of crashing the app
        return {"ok": False, "text": "Could not reach Slack. Try again."}
    return {"ok": True, "text": f"Sent to #{name}"}
