#!/usr/bin/env python3
"""AI subject cut-out (Photoshop-style select subject) with rembg (MIT, github.com/danielgatis/rembg).
Optional: pip install "rembg[cpu]". Usage: cutout.py in.jpg out.png  -> transparent PNG of the subject."""
import sys
from rembg import remove, new_session
from PIL import Image
img = Image.open(sys.argv[1]).convert('RGB')
remove(img, session=new_session('isnet-general-use')).save(sys.argv[2])
print(sys.argv[2])
