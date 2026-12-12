import json, os, sys, urllib.request
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "nauarch-asset-fetch"}
OUT = sys.argv[1]
SIZE = int(sys.argv[2])


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


for asset in sys.argv[3:]:
    info = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
    for kind, key in (("diff", "Diffuse"), ("nor", "nor_gl")):
        if key not in info:
            continue
        src = os.path.join(HERE, "src", "tex", f"{asset}_{kind}.jpg")
        os.makedirs(os.path.dirname(src), exist_ok=True)
        if not os.path.exists(src):
            open(src, "wb").write(get(info[key]["1k"]["jpg"]["url"]))
        os.makedirs(OUT, exist_ok=True)
        Image.open(src).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(OUT, f"{asset}_{kind}.jpg"), quality=84)
    print(asset)
