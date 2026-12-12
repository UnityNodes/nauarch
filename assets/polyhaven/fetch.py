import json, os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "nauarch-asset-fetch"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def fetch(asset, res="1k"):
    info = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
    gl = info["gltf"][res]["gltf"]
    out = os.path.join(HERE, "src", asset)
    os.makedirs(out, exist_ok=True)
    main = os.path.join(out, os.path.basename(gl["url"]))
    if not os.path.exists(main):
        open(main, "wb").write(get(gl["url"]))
    for rel, f in gl.get("include", {}).items():
        path = os.path.join(out, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            open(path, "wb").write(get(f["url"]))
    print(main)


for a in sys.argv[1:]:
    fetch(a)
