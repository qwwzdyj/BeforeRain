"""Rebuild the double-click demo from the same dashboard without reading credentials."""
from pathlib import Path
import base64
import re

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
ONLINE = 'http://36.140.247.61:18080/beforerain/'


def read(name):
    return (WEB / name).read_text(encoding='utf-8')


def uri(name):
    return 'data:image/svg+xml;base64,' + base64.b64encode((WEB / name).read_bytes()).decode()


def page():
    html = read('sandbox.html').replace('brand.svg', uri('brand.svg'))
    html = html.replace('href="./" title="返回项目首页"', f'href="{ONLINE}" title="打开联机版" target="_blank" rel="noopener"')
    css = ''.join(read(n) for n in ('style.css','map.css','tour.css')).replace('yard.svg', uri('yard.svg'))
    html = re.sub(r'<link rel="stylesheet".*?</head>', lambda _: '<style>'+css+'</style></head>', html, flags=re.S)
    # A single inline sprite with prefixed IDs prevents collisions with controls like #play.
    sprite = read('icons.svg').replace('id="','id="pic-').replace('<svg ','<svg width="0" height="0" style="position:absolute" ',1)
    html = html.replace('<body>', '<body>'+sprite)
    html = html.replace('>同步千舆路线</button>', '>高德地图</button>')
    html = re.sub(r'<button id="sync".*?</button><div class="sep"></div>', '<button id="sync" hidden>高德地图</button>', html)
    html = html.replace('>路线复核</button>', '>高德路线复核</button>')
    html = html.replace('<button id="geo" class="outline"><i data-i="search"></i>千舆 · 核验候选地址</button>',
                        f'<a class="outline inline" href="{ONLINE}" target="_blank" rel="noopener" style="justify-content:center;margin-top:auto"><i data-i="external-link"></i>打开千舆联机版</a><button id="geo" hidden></button>')
    app = re.sub(r'^import .*?$', '', read('app.js'), flags=re.M).replace('icons.svg#','#pic-')
    app = re.sub(r'^const service=await fetch.*$', 'const service={}', app, flags=re.M)
    sources = [read('map.js'), read('engine.js'), read('tour.js'), app]
    combined = '\n;\n'.join(sources).replace('export function ', 'function ').replace('export async function ', 'async function ')
    assert 'import {' not in combined and 'export function' not in combined
    marker = '<script src="map.js"></script><script type="module" src="app.js"></script>'
    assert marker in html
    return html.replace(marker, '<script type="module">'+combined+'</script>')


if __name__ == '__main__':
    (ROOT / '双击体验.html').write_text(page(), encoding='utf-8')
