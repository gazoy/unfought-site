"""Draws the page's pictures from the contract's own SVGs (chain/svg/1..169.svg, byte-checked against the contract).
Usage, from the site folder: python source/render_art.py <folder of the 169 svg files>"""
import io,sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
SRC=Path(sys.argv[1]).resolve();OUT=Path(__file__).resolve().parent.parent/'art'
(OUT/'small').mkdir(parents=True,exist_ok=True)
# name, battle, left, top and width of each close-up, as parts of the picture (height is 330/427 of the width)
CLOSE=[('line',150,.052,.07,.4),('bamboo',116,.28,.318,.4),('wall',66,.382,.449,.526)]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    g=b.new_page(viewport={'width':1200,'height':1200})
    def draw(t,z=1200,clip=None):
        tmp=SRC/'_x.html';tmp.write_text(f'<body style="margin:0"><img src="{t}.svg" width="{z}" height="{z}">');g.goto(tmp.as_uri())
        g.wait_for_function('document.images[0].complete&&document.images[0].naturalWidth>0')
        return Image.open(io.BytesIO(g.screenshot(clip=clip,full_page=bool(clip)))).convert('RGB')
    wall=Image.new('RGB',(2080,2080))
    for t in range(1,170):
        im=draw(t);im.save(OUT/f'{t}.webp',quality=80,method=4)
        r,c=divmod(t-1,13);wall.paste(im.resize((160,160),Image.LANCZOS),(c*160,r*160))
        if r==c:im.resize((600,600),Image.LANCZOS).save(OUT/'small'/f'{t}.webp',quality=80)
    wall.save(OUT/'wall.webp',quality=82,method=6)
    for n,t,x,y,w in CLOSE:
        z=round(1000/w);g.set_viewport_size({'width':z,'height':z})
        h=1000*330/427;draw(t,z,{'x':round(x*z),'y':round(y*z),'width':1000,'height':round(h)}).save(OUT/f'close-{n}.webp',quality=80,method=6)
    (SRC/'_x.html').unlink()
