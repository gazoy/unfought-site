# Unfought: the website

The page for [Unfought](https://etherscan.io/address/0xdd89e1f5cD5c448Fa79C9338D8319A1D29aae2C5), 169 battles between the 13 chapters of *The Art of War*, by Gareth Oyston.

It is a static page: `index.html`, `app.js`, `style.css`, and the pictures and fonts they use. It loads nothing from other sites. It reads Ethereum through four public nodes and believes an answer only when two of them agree. If they can’t say how a mint ended, it asks the visitor’s wallet. It stores nothing in the browser.

- Change words in `source/index.template.html`, then run `python source/build.py`. Never edit `index.html` by hand.
- `python source/build.py --check` says whether `index.html` is what the sources build.
- `CNAME` holds the site's address, www.unfought.art. Build again after changing it.
- `source/render_art.py` draws the pictures from the contract's own SVGs.

Fonts: Barlow, Barlow Condensed and Noto Serif TC, under the SIL Open Font License (see `fonts/`).
Pictures and words: © Gareth Oyston.
