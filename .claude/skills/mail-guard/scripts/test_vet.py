import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vet import vet

OK = "mx.google.com; dkim=pass header.i=@google.com; spf=pass; dmarc=pass (p=REJECT) header.from=google.com"


def mail(**kw):
    base = {"from": "Google <no-reply@accounts.google.com>", "subject": "", "text": "", "auth": [OK]}
    return vet({**base, **kw})


class Vet(unittest.TestCase):
    def test_basic_sign_in_is_low(self):
        r = mail(subject="You shared some Google Account data with example.app", text="you used Sign in with Google")
        self.assertEqual((r["verdict"], r["urgency"]), ("GENUINE", "low"))

    def test_new_device_is_high(self):
        self.assertEqual(mail(subject="New sign-in on Windows")["urgency"], "high")

    def test_password_change_beats_sign_in(self):
        r = mail(subject="Your password was changed", text="Sign in with Google")
        self.assertEqual((r["verdict"], r["urgency"]), ("GENUINE", "high"))

    def test_brand_on_wrong_domain(self):
        r = vet({"from": "Google Security <alert@google-help.example>", "auth": [OK.replace("google.com;", "x;", 1)]})
        self.assertEqual(r["verdict"], "SUSPICIOUS")

    def test_lookalike_suffix_is_not_official(self):
        self.assertEqual(vet({"from": "a@notgoogle.com", "auth": []})["verdict"], "SUSPICIOUS")

    def test_forged_lower_header_is_ignored(self):
        self.assertEqual(mail(auth=["evil.example; dmarc=pass header.from=google.com", OK])["verdict"], "UNCERTAIN")

    def test_dmarc_fail(self):
        self.assertEqual(mail(auth=[OK.replace("dmarc=pass", "dmarc=fail")])["verdict"], "SUSPICIOUS")

    def test_hidden_link(self):
        r = mail(html='<a href="https://evil.example/x">myaccount.google.com</a>')
        self.assertEqual(r["verdict"], "SUSPICIOUS")

    def test_crypto_balance_scam(self):
        r = vet({"from": "x@some.example", "subject": "ACTION REQUIRED", "text": "Connect your wallet", "auth": []})
        self.assertEqual((r["verdict"], r["urgency"]), ("SUSPICIOUS", "ignore"))

    def test_unknown_sender_never_genuine(self):
        a = OK.replace("google.com", "shop.example").replace("mx.shop.example", "mx.google.com")
        self.assertEqual(vet({"from": "a@shop.example", "auth": [a]})["verdict"], "UNCERTAIN")

    def test_empty_message(self):
        self.assertEqual(vet({})["verdict"], "UNCERTAIN")


if __name__ == "__main__":
    unittest.main()
