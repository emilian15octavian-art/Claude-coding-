# Language tools

| Tool | What for | Licence |
|---|---|---|
| [LanguageTool](https://github.com/languagetool-org/languagetool) 6.6 | Grammar and spelling, runs offline here: en, ro, fr, it, es, de, nl, pl, ru, el, ar | LGPL-2.1 (used as a tool, not shipped on the site) |
| [andrewyng/translation-agent](https://github.com/andrewyng/translation-agent) | The translate, criticise, improve loop (method only, no code copied) | MIT |
| cspell (already in the repo) | Spelling of every built page | MIT |
| [COMET](https://github.com/Unbabel/COMET), [Vale](https://github.com/errata-ai/vale), [Typograf](https://github.com/typograf/typograf) | Looked at, not installed: COMET needs a large model and a GPU to be useful; Vale is for house style in English; Typograf is for Russian typography | Apache-2.0, MIT, MIT |

## Run LanguageTool
1. Once: a Maven `pom.xml` with `org.languagetool:language-<code>:6.6` for each language, then `mvn dependency:copy-dependencies -DoutputDirectory=lib` (155 MB, keep it outside the repo).
2. `javac -cp "lib/*" -d . tools/lang/LtCheck.java`
3. `python3 tools/lang/extract.py out` (from the repo root), then per language, 4 at a time: `java -cp ".:lib/*" LtCheck out/ro.tsv`

Most findings are music words (metalcore, groove, merch). Read the rest one by one. Hungarian, Bulgarian and Serbian have no LanguageTool: `check:spelling` has no dictionary for them either, so they need a native reader first.
