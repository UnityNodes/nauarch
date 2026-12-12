import os, shutil, sys
import numpy as np
from PIL import Image

TAR = (np.array([16, 13, 14]), np.array([104, 84, 74]))
OXBLOOD = (np.array([30, 8, 10]), np.array([168, 36, 42]))
GILT = (np.array([46, 32, 12]), np.array([214, 164, 78]))
SAIL = (np.array([24, 14, 16]), np.array([168, 52, 58]))
RIG_DARK = 0.55
RED_EDGE = (14.0, 48.0)
GILT_EDGE = (22.0, 60.0)


def ramp(lum, pair):
    low, high = pair
    return low + (high - low) * lum[..., None]


def band(v, edge):
    return np.clip((v - edge[0]) / (edge[1] - edge[0]), 0, 1)[..., None]


def hull(px):
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    red = band(r - np.maximum(g, b), RED_EDGE)
    gilt = band(np.minimum(r, g) - b, GILT_EDGE) * (1 - red)
    out = ramp(lum, TAR)
    out = out * (1 - red) + ramp(lum, OXBLOOD) * red
    return out * (1 - gilt) + ramp(lum, GILT) * gilt


def sails(px):
    lum = px.mean(axis=2) / 255
    lum = np.clip((lum - lum.mean()) * 1.6 + 0.5, 0, 1)
    return ramp(lum, SAIL)


def restyle(path):
    name = os.path.basename(path)
    if "_diff_" not in name:
        return
    px = np.asarray(Image.open(path).convert("RGB"), dtype=np.float32)
    if "_sails_" in name:
        out = sails(px)
    elif "_rigging_" in name:
        out = px * RIG_DARK
    else:
        out = hull(px)
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(path, quality=92)
    print("restyled", name)


src, dst = sys.argv[1], sys.argv[2]
if os.path.exists(dst):
    shutil.rmtree(dst)
shutil.copytree(src, dst)
for root, _, files in os.walk(dst):
    for f in files:
        if f.endswith(".jpg"):
            restyle(os.path.join(root, f))
