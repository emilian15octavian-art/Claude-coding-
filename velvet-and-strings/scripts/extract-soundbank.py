"""Extract a compact offline sound bank from gleitz/midi-js-soundfonts (FluidR3_GM, CC BY 3.0).
Usage: python3 -I scripts/extract-soundbank.py <dir with *-mp3.js files> <out dir www/sounds>
Keeps every 3rd semitone inside each instrument's useful range; the sampler pitch-shifts the gaps (<= 1.5 semitones)."""
import base64, json, os, re, sys

SRC, OUT = sys.argv[1], sys.argv[2]
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
BANK = {  # id: (file, label, group, lo, hi)
    'piano':   ('acoustic_grand_piano', 'Grand Piano', 'keys', 33, 96),
    'epiano':  ('electric_piano_1', 'Electric Piano', 'keys', 36, 93),
    'organ':   ('drawbar_organ', 'Drawbar Organ', 'keys', 36, 93),
    'nylon':   ('acoustic_guitar_nylon', 'Nylon Guitar', 'guitar', 40, 85),
    'steel':   ('acoustic_guitar_steel', 'Steel Guitar', 'guitar', 40, 85),
    'clean':   ('electric_guitar_clean', 'Clean Electric', 'guitar', 40, 85),
    'strings': ('string_ensemble_1', 'String Ensemble', 'strings', 36, 93),
    'violin':  ('violin', 'Solo Violin', 'strings', 55, 96),
    'cello':   ('cello', 'Cello', 'strings', 36, 76),
    'bass':    ('electric_bass_finger', 'Finger Bass', 'bass', 28, 61),
    'choir':   ('choir_aahs', 'Choir Aahs', 'voice', 45, 84),
    'pad':     ('pad_2_warm', 'Warm Pad', 'synth', 36, 84),
    'saw':     ('lead_2_sawtooth', 'Saw Lead', 'synth', 45, 93),
    'brass':   ('brass_section', 'Brass Section', 'brass', 40, 84),
    'harmonica': ('harmonica', 'Harmonica', 'lead', 57, 93),
    'whistle': ('whistle', 'Whistle', 'lead', 60, 96),
}
pat = re.compile(r'"([A-G]b?-?\d)"\s*:\s*"data:audio/mp3;base64,([A-Za-z0-9+/=]+)"')
manifest, total = {}, 0
for iid, (fname, label, group, lo, hi) in BANK.items():
    text = open(os.path.join(SRC, fname + '-mp3.js'), encoding='utf-8').read()
    notes = {name: b64 for name, b64 in pat.findall(text)}
    os.makedirs(os.path.join(OUT, iid), exist_ok=True)
    kept = []
    for m in range(lo, hi + 1, 3):
        name = NAMES[m % 12] + str(m // 12 - 1)
        if name not in notes:
            continue
        data = base64.b64decode(notes[name])
        with open(os.path.join(OUT, iid, f'{m}.mp3'), 'wb') as f:
            f.write(data)
        kept.append(m); total += len(data)
    manifest[iid] = {'label': label, 'group': group, 'notes': kept}
    print(f'{iid:10s} {len(kept):2d} notes {lo}-{hi}')
with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
    json.dump({'source': 'FluidR3_GM via gleitz/midi-js-soundfonts', 'license': 'CC BY 3.0', 'instruments': manifest}, f, indent=1)
print('total MB', round(total / 1e6, 2))
