#!/usr/bin/env python3
"""Rule-based check of a security email. Offline, standard library only."""
import json
import re
import sys
from email.utils import parseaddr
from html import unescape
from urllib.parse import urlsplit

# Brand -> domains it really sends from or links to.
BRANDS = {
    "google": ["google.com", "youtube.com", "withgoogle.com"],
    "revolut": ["revolut.com"],
    "bcr": ["bcr.ro"],
    "paypal": ["paypal.com"],
    "facebook": ["facebookmail.com", "facebook.com", "meta.com"],
    "instagram": ["instagram.com", "facebookmail.com", "meta.com"],
    "microsoft": ["microsoft.com", "microsoftonline.com"],
    "apple": ["apple.com"],
    "github": ["github.com"],
    "bybit": ["bybit.com"],
    "binance": ["binance.com"],
}
# First match wins, so the most serious events come first.
EVENTS = [
    ("password or recovery change", "high",
     r"account (was )?recovered|cont\w* (a fost )?recuperat|password (was |has been )?(changed|reset)|recovery (email|phone)[^.]{0,40}(changed|added|updated)"
     r"|2-step verification[^.]{0,30}(off|disabled|removed)|parol\w+ (a fost )?(schimbat|modificat|resetat)"),
    ("new device or blocked sign-in", "high",
     r"new (sign-?in|log-?in|device)|sign-?in attempt|suspicious (activity|sign-?in)"
     r"|(conectare|autentificare) nou|dispozitiv nou"),
    ("app got access to account data", "medium",
     r"(granted|given|has|allowed)\s+access to your (linked )?(google )?(account|gmail|drive|contacts|calendar)"
     r"|you allowed [^.]{1,60} access to|a primit acces la contul"
     r"|oauth application has been (added|authori[sz]ed)|personal access token[^.]{0,30}(added|created)"
     r"|(read|send|delete|manage)[^.]{0,30}(your )?(gmail|email messages|drive files|contacts)"),
    ("basic sign-in with an app", "low",
     r"sign in with google|you shared some google account data"),
]
DEMANDS = [
    ("asks for a password, code or card", r"(send|reply with|confirm|provide|enter)[^.]{0,40}(password|pin\b|cvv|card number|security code|seed phrase|recovery phrase)"),
    ("asks for money or a wallet connection", r"(pay|send|transfer)[^.]{0,40}(fee|tax|deposit|btc|bitcoin|usdt|usdc)|connect your wallet|release (your )?funds"),
    ("pushes you to hurry or be locked out", r"within \d+ hours|account (will be|has been) (suspended|closed|limited)|act(ion)? (now|required)|final (notice|warning)"),
]


def host_in(host, domains):
    return any(host == d or host.endswith("." + d) for d in domains)


def google_auth(headers):
    """Only the top header added by Gmail counts; a sender can forge lower ones."""
    if isinstance(headers, str):
        headers = [headers]
    top = (headers or [""])[0].strip().lower()
    if not re.match(r"mx\.google\.com\s*;", top):
        return None, ""
    result = re.search(r"\bdmarc=(\w+)", top)
    domain = re.search(r"header\.from=([\w.-]+)", top)
    return (result.group(1) if result else None), (domain.group(1) if domain else "")


def vet(msg):
    name, addr = parseaddr(msg.get("from") or "")
    domain = addr.rpartition("@")[2].lower()
    html = msg.get("html") or ""
    text = re.sub(r"(?is)<(style|script).*?</\1>|<[^>]+>", " ", (msg.get("text") or "") + " " + html)
    body = re.sub(r"\s+", " ", unescape((msg.get("subject") or "") + ". " + text)).lower()
    bad, unsure, good = [], [], []

    dmarc, checked = google_auth(msg.get("auth"))
    if dmarc == "pass" and checked and (host_in(domain, [checked]) or host_in(checked, [domain])):
        good.append(f"Gmail confirmed it was sent by {domain}")
    elif dmarc == "fail":
        bad.append(f"Gmail could not confirm {domain}: sender check failed")
    else:
        unsure.append("no usable sender check from Gmail")

    known = None
    for brand, domains in BRANDS.items():
        if host_in(domain, domains):
            known = domains
            good.append(f"{domain} is an official {brand} domain")
        elif re.search(rf"\b{brand}\b", name.lower()) or brand in domain:
            bad.append(f"claims to be {brand}, but was sent from {domain or 'no address'}")
    if domain.startswith("xn--") or ".xn--" in domain or not domain.isascii():
        bad.append("sender domain uses look-alike letters")
    if known is None and not bad:
        unsure.append(f"{domain or 'sender'} is not on the known list: look it up")

    reply = parseaddr(msg.get("reply_to") or "")[1].rpartition("@")[2].lower()
    if reply and not (host_in(reply, [domain]) or host_in(domain, [reply]) or (known and host_in(reply, known))):
        (bad if known else unsure).append(f"replies go elsewhere: {reply}")

    for href, label in re.findall(r"""(?is)<a\b[^>]*?href=["']([^"']+)["'][^>]*>(.*?)</a>""", html):
        try:
            real = (urlsplit(unescape(href)).hostname or "").lower()
        except ValueError:
            bad.append("contains a malformed link")
            continue
        shown = re.search(r"(?:https?://)?((?:[\w-]+\.)+[a-z]{2,})", re.sub(r"<[^>]+>", "", label).strip().lower())
        if real and shown and not (host_in(real, [shown[1]]) or host_in(shown[1], [real]) or (known and host_in(real, known))):
            # Newsletters wrap links in trackers; a fake link to a known brand is the real danger.
            fake_brand = any(host_in(shown[1], d) for d in BRANDS.values())
            (bad if fake_brand or dmarc != "pass" else unsure).append(f"link shows {shown[1]} but opens {real}")

    demands = [label for label, rx in DEMANDS if re.search(rx, body)]
    # A confirmed bank may warn about fees or codes, so there it is a doubt, not proof.
    official = dmarc == "pass" and known is not None and not bad
    for label in demands:
        soft = official or (label.startswith("pushes") and dmarc == "pass")
        (unsure if soft else bad).append(label)

    event, urgency = next(((e, u) for e, u, rx in EVENTS if re.search(rx, body)), ("other", "review"))
    verdict = "SUSPICIOUS" if bad else "UNCERTAIN" if unsure else "GENUINE"
    if verdict == "SUSPICIOUS":
        urgency = "ignore"
    return {"verdict": verdict, "event": event, "urgency": urgency,
            "reasons": list(dict.fromkeys(bad + unsure + good))}


if __name__ == "__main__":
    print(json.dumps(vet(json.load(sys.stdin)), indent=2, ensure_ascii=False))
