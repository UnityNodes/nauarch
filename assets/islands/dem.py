import base64, io, json, math, sys, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

TILE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
SIZE = 128
MARGIN = 1.3

ISLANDS = [
    ("capri", 40.548, 14.226, 4.5, 13),
    ("stromboli", 38.791, 15.213, 3.6, 13),
    ("tavolara", 40.903, 9.712, 3.8, 13),
    ("montecristo", 42.334, 10.310, 3.2, 13),
    ("marettimo", 37.968, 12.060, 4.6, 13),
    ("moorea", -17.535, -149.830, 10.5, 12),
    ("alicudi", 38.543, 14.352, 2.4, 14),
    ("lord_howe", -31.560, 159.080, 7.5, 13),
    ("salina", 38.560, 14.850, 4.5, 13),
    ("robinson_crusoe", -33.640, -78.840, 13.0, 12),
    ("thera", 36.395, 25.460, 10.0, 12),
    ("molokini", 20.6325, -156.4960, 0.9, 15),
]


def tile_xy(lat, lon, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def fetch(z, x, y, cache):
    p = cache / f"{z}_{x}_{y}.png"
    if not p.exists():
        req = urllib.request.Request(TILE.format(z=z, x=x, y=y), headers={"User-Agent": "dem-fetch"})
        p.write_bytes(urllib.request.urlopen(req, timeout=30).read())
    a = np.asarray(Image.open(p).convert("RGB"), dtype=np.float64)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def mosaic(lat, lon, half_km, z, cache):
    cx, cy = tile_xy(lat, lon, z)
    km_per_tile = 40075 * math.cos(math.radians(lat)) / 2 ** z
    span = half_km / km_per_tile
    x0, x1 = int(math.floor(cx - span)), int(math.floor(cx + span))
    y0, y1 = int(math.floor(cy - span)), int(math.floor(cy + span))
    rows = [np.hstack([fetch(z, x, y, cache) for x in range(x0, x1 + 1)]) for y in range(y0, y1 + 1)]
    return np.vstack(rows), ((cx - x0) * 256, (cy - y0) * 256)


def island(name, lat, lon, half_km, z, cache):
    elev, (px, py) = mosaic(lat, lon, half_km, z, cache)
    land = elev > 0.5
    labels, _ = ndimage.label(land)
    ys, xs = np.nonzero(labels)
    near = np.argmin((xs - px) ** 2 + (ys - py) ** 2)
    own = labels == labels[ys[near], xs[near]]
    oy, ox = np.nonzero(own)
    cy, cx = oy.mean(), ox.mean()
    reach = math.sqrt(((oy - cy) ** 2 + (ox - cx) ** 2).max())
    half = reach * MARGIN
    e = np.where(own, np.maximum(elev, 0.5), 0.0)
    e = ndimage.gaussian_filter(e, sigma=max(0.6, half / SIZE * 0.5)) * own
    y0, x0 = cy - half, cx - half
    gy, gx = np.mgrid[0:SIZE, 0:SIZE].astype(np.float64)
    coords = [y0 + (gy + 0.5) * 2 * half / SIZE, x0 + (gx + 0.5) * 2 * half / SIZE]
    out = ndimage.map_coordinates(e, coords, order=1, mode="constant", cval=0.0)
    mask = ndimage.map_coordinates(own.astype(np.float64), coords, order=1, mode="constant", cval=0.0) > 0.5
    top = out[mask].max()
    q = np.where(mask, np.clip(np.round(out / top * 254) + 1, 1, 255), 0).astype(np.uint8)
    print(name, "top m", round(float(elev[own].max())), "px reach", round(reach), "land", round(mask.mean(), 3), file=sys.stderr)
    return {"name": name, "size": SIZE, "fill": round(float(mask.mean()), 4), "data": base64.b64encode(q.tobytes()).decode()}


def main():
    out, cache = Path(sys.argv[1]), Path(sys.argv[2])
    cache.mkdir(parents=True, exist_ok=True)
    dems = [island(*i, cache) for i in ISLANDS]
    out.write_text(json.dumps(dems, separators=(",", ":")))
    for d in dems:
        a = np.frombuffer(base64.b64decode(d["data"]), dtype=np.uint8).reshape(SIZE, SIZE)
        Image.fromarray(a).save(cache / f"preview_{d['name']}.png")


main()
