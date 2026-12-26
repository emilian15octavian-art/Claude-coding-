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

    def test_official_bank_warning_is_not_called_a_scam(self):
        a = OK.replace("header.from=google.com", "header.from=revolut.com")
        r = vet({"from": "Revolut <no-reply@revolut.com>", "text": "Never pay a deposit to strangers", "auth": [a]})
        self.assertEqual((r["verdict"], r["urgency"]), ("UNCERTAIN", "review"))

    def test_hurry_from_unchecked_sender(self):
        self.assertEqual(vet({"from": "a@x.example", "subject": "ACTION REQUIRED", "auth": []})["verdict"], "SUSPICIOUS")

    def test_newsletter_tracker_is_only_a_doubt(self):
        a = OK.replace("header.from=google.com", "header.from=n.example")
        m = {"from": "a@n.example", "auth": [a]}
        self.assertEqual(vet({**m, "html": '<a href="https://t.example">shop.example</a>'})["verdict"], "UNCERTAIN")
        self.assertEqual(vet({**m, "html": '<a href="https://t.example">google.com</a>'})["verdict"], "SUSPICIOUS")

    def test_oauth_app_added(self):
        self.assertEqual(mail(subject="A third-party OAuth application has been added to your account")["urgency"], "medium")

    def test_real_google_wording(self):
        for text, urgency in [
            ("SomeApp was granted access to your linked Google Account", "medium"),
            ("You allowed SomeApp for Google Drive access to some of your Google Account data", "medium"),
            ("SomeApp a primit acces la contul tău Google conectat", "medium"),
            ("Your Google Account was recovered successfully", "high"),
            ("Conectare nouă pe un dispozitiv", "high"),
        ]:
            self.assertEqual(mail(text=text)["urgency"], urgency, text)

    def test_empty_message(self):
        self.assertEqual(vet({})["verdict"], "UNCERTAIN")


if __name__ == "__main__":
    unittest.main()
