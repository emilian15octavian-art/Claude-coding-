#!/usr/bin/env python3
"""Shorten a long background text before giving it to a model (Microsoft LLMLingua-2, local, free).

shorten.py FILE [--keep 0.5]   prints the short text; sizes go to stderr
shorten.py --self-test
Only for long reading material. Never for rules, lyrics, contracts, numbers that matter or anything people read:
it drops words, so the meaning can shift. Words such as "not" and "never" are kept on purpose.
"""
import re
import sys

MODEL = "microsoft/llmlingua-2-bert-base-multilingual-cased-meetingbank"
REV = "5f0c82792b7ea14c6484e015b6a072009496b7f2"
NO = ["not", "never", "no", "only", "without", "nu", "fără"]
KEEP = [v for w in NO for v in (w, w.capitalize())] + ["'", "\n", ".", "?", "!"]
COUNT = re.compile(r"\b(?:not|never|no|only|without)\b", re.I)


def load():
    import tiktoken
    from transformers import AutoTokenizer
    tok = AutoTokenizer.from_pretrained(MODEL, revision=REV)

    class Counter:  # LLMLingua only counts with this; the model's own tokenizer avoids a download
        def encode(self, text, **_):
            return tok.encode(text, add_special_tokens=False)
    tiktoken.encoding_for_model = lambda _name: Counter()
    from llmlingua import PromptCompressor
    return PromptCompressor(model_name=MODEL, use_llmlingua2=True, device_map="cpu",
                            model_config={"trust_remote_code": False, "revision": REV})


def shorten(tool, text, keep):
    r = tool.compress_prompt(text, rate=keep, force_tokens=KEEP, force_reserve_digit=True)
    return r["compressed_prompt"], r["origin_tokens"], r["compressed_tokens"]


def main(a):
    if not a or a[0] in ("-h", "--help"):
        sys.exit(__doc__)
    keep = float(a[a.index("--keep") + 1]) if "--keep" in a else 0.5
    if a[0] == "--self-test":
        text = ("The band plays loud music in a small room near the station every week. Never post without asking the "
                "owner first. The meeting lasted for 45 minutes and everybody talked about the weather for a while. "
                "Do not change the titles of the songs. Only the owner can approve a payment of 316 euro. ") * 3
        out, before, after = shorten(load(), text, keep)
        ok = after < before * 0.8 and len(COUNT.findall(out)) == len(COUNT.findall(text)) and out.count("316") == 3
        print(out[:300], f"\n{before} -> {after} tokens", "OK" if ok else "FAIL")
        sys.exit(0 if ok else 1)
    text = open(a[0], encoding="utf-8").read()
    out, before, after = shorten(load(), text, keep)
    print(out)
    print(f"{before} -> {after} tokens; no/not/never words {len(COUNT.findall(text))} -> {len(COUNT.findall(out))}",
          file=sys.stderr)


main(sys.argv[1:])
