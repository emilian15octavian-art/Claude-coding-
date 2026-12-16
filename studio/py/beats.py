#!/usr/bin/env python3
"""Beat + downbeat tracking with Beat This! (MIT, CPJKU, ISMIR 2024 state of the art).
Optional: pip install beat-this. Usage: beats.py song.wav -> {"beats":[...], "downbeats":[...]}"""
import json, sys
from beat_this.inference import File2Beats
beats, downbeats = File2Beats(device='cpu', dbn=False)(sys.argv[1])
json.dump({'beats': [round(float(b), 3) for b in beats], 'downbeats': [round(float(d), 3) for d in downbeats]}, sys.stdout)
