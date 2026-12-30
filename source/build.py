"""Builds index.html from source/index.template.html.

    python source/build.py            build index.html
    python source/build.py --check    fail if index.html is not what the sources build

The address and the public nodes are read from app.js, so the page and its security policy
cannot name different ones. The site's own address comes from the CNAME file, if there is one."""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
read = lambda p: p.read_bytes().decode()
app = read(ROOT / "app.js")
addr = re.search(r'var ADDR = "(0x[0-9a-fA-F]{40})"', app).group(1)
nodes = re.findall(r'"(https?://[^"]+)"', re.search(r"var NODES = \[(.*?)\]", app, re.S).group(1))
assert len(nodes) >= 2
C = re.findall(r'\["([^"]+)", "([^"]+)", "(#[0-9A-F]{6})"\]', app)
assert len(C) == 13

slips = "\n".join(
    f'<button type="button" class="slip c{i}" data-n="{i}" aria-pressed="false" aria-label="{en}">'
    f'<span class="zh" lang="zh-Hant">{zh}</span><span class="en">{en}</span><span class="n">{i}</span></button>'
    for i, (en, zh, _) in enumerate(C, 1))


def label(t):
    a, b = divmod(t - 1, 13)
    return f"#{t}: {C[a][0]}, unfought" if a == b else f"#{t}: {C[a][0]} against {C[b][0]}"


peace = "\n".join(
    f'<a href="#battle-{t}"><img src="art/small/{t}.webp" width="600" height="600" loading="lazy" alt="{label(t)}"></a>'
    for t in range(1, 170, 14))
cells = "\n".join(
    f'<a href="#battle-{t}" data-id="{t}" class="r{(t - 1) // 13} k{(t - 1) % 13}" aria-label="{label(t)}"></a>'
    for t in range(1, 170))

host = ""
cname = ROOT / "CNAME"
if cname.exists():
    name = read(cname).strip()
    assert re.fullmatch(r"[a-z0-9.-]+\.[a-z]+", name)
    u = f"https://{name}/"
    host = (f'<link rel="canonical" href="{u}">\n<meta property="og:url" content="{u}">\n<meta property="og:type" content="website">\n'
            f'<meta property="og:title" content="Unfought">\n<meta property="og:description" content="Sun Tzu’s 13 chapters go to war. Pick two.">\n'
            f'<meta property="og:image" content="{u}share.jpg">\n<meta name="twitter:card" content="summary_large_image">\n')

page = read(ROOT / "source" / "index.template.html")
for k, v in {"CONNECT": " ".join(nodes), "HOST": host, "ADDR": addr, "SLIPS": slips, "PEACE": peace, "CELLS": cells}.items():
    assert f"__{k}__" in page
    page = page.replace(f"__{k}__", v)
assert "__" not in page and "\r" not in page

out = ROOT / "index.html"
if "--check" in sys.argv:
    sys.exit(0 if out.exists() and read(out) == page else "index.html is not what the sources build. Run: python source/build.py")
out.write_bytes(page.encode())
print(f"index.html, {len(page.encode())} bytes, contract {addr}")
