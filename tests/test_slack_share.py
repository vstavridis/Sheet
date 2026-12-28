import base64
import sys
from pathlib import Path

import pytest
from slack_sdk.errors import SlackApiError

sys.path.insert(0, str(Path(__file__).parent.parent))
import slack_share

IMAGE = slack_share.PNG_PREFIX + base64.b64encode(b"png").decode()
SECRETS = {"slack": {"bot_token": "A", "channel": "communication",
                     "SLACK_QUOTE_CHANNEL": "Printer", "SLACK_BOT_TOKEN": "B"}}


class Secrets(dict):
    to_dict = dict.copy


class Client:
    error = None
    sent = []

    def __init__(self, token):
        self.token = token

    def conversations_list(self, types, **_):
        name, cid = ("communication", "C1") if types == "public_channel" else ("printer", "C2")
        return [{"channels": []}, {"channels": [{"name": name, "id": cid}]}]

    def files_upload_v2(self, channel, content, **_):
        if self.error:
            raise SlackApiError("no", self.error)
        self.sent.append((self.token, channel, content))


@pytest.fixture(autouse=True)
def slack(monkeypatch):
    monkeypatch.setattr(slack_share.st, "secrets", Secrets(SECRETS))
    monkeypatch.setattr(slack_share, "WebClient", Client)
    monkeypatch.setattr(Client, "sent", [])


def test_each_channel_uses_its_own_token():
    assert slack_share.send(IMAGE, "communication", "t") == {"ok": True, "text": "Sent to #communication"}
    assert slack_share.send(IMAGE, "Printer", "t")["ok"]
    assert Client.sent == [("A", "C1", b"png"), ("B", "C2", b"png")]


def test_names_above_the_slack_section(monkeypatch):
    monkeypatch.setattr(slack_share.st, "secrets", Secrets(SLACK_QUOTE_CHANNEL="#Printer", SLACK_BOT_TOKEN="B"))
    assert slack_share.channels() == {"Printer": "B"}


def test_no_secrets(monkeypatch):
    monkeypatch.setattr(slack_share.st, "secrets", Secrets())
    assert "not set up" in slack_share.send(IMAGE, "", "t")["text"]


def test_only_configured_channels_and_pictures():
    assert not slack_share.send(IMAGE, "general", "t")["ok"]
    assert not slack_share.send("data:text/html;base64,AA", "Printer", "t")["ok"]
    assert Client.sent == []


def test_slack_errors_are_explained(monkeypatch):
    monkeypatch.setattr(Client, "error", {"error": "missing_scope", "needed": "files:write"})
    assert "files:write" in slack_share.send(IMAGE, "Printer", "t")["text"]
