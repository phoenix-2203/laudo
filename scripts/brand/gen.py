"""Generate the Laudo brand kit: SVG masters, PNG sizes, favicon.ico."""
import io, os, sys
import cairosvg
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image

OUT = sys.argv[1]
FONTS = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

NIGHT, PLUM, MIST = '#18121F', '#2A2035', '#F3EEF8'
LAV, SAGE = '#B9A6F2', '#8FD1AE'
LAV_D, SAGE_D = '#4837A2', '#3B6E4D'

A = 'M4.75 19.75C4.5 12 9 8 13.5 8.2C17 8.3 20.5 11.6 23.5 14.1'
B = 'M27.25 12.25C27.5 20 23 24 18.5 23.8C15 23.7 11.5 20.4 8.5 17.9'
MARK_VB = (2.75, 6.2, 26.5, 19.6)  # tight box around both strokes, stroke included


def strokes(c1, c2, w=2.0):
    return (f'<g fill="none" stroke-width="{w}" stroke-linecap="round">'
            f'<path d="{A}" stroke="{c1}"/><path d="{B}" stroke="{c2}"/></g>')


def mark_svg(c1, c2):
    x, y, w, h = MARK_VB
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" width="{w*20:.0f}" height="{h*20:.0f}">{strokes(c1, c2)}</svg>'


def tile_svg(size=32, w=2.0, pad=1.0, rx=7, bg=NIGHT):
    # The mark centred on a rounded tile, scaled by pad (1 = as on the site).
    s = pad
    t = f'translate(16 16) scale({s}) translate(-16 -16)'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="{size}" height="{size}">'
            f'<rect width="32" height="32" rx="{rx}" fill="{bg}"/><g transform="{t}">{strokes(LAV, SAGE, w)}</g></svg>')


def text_path(word, font_file, size):
    f = TTFont(font_file)
    gs = f.getGlyphSet()
    cmap = f.getBestCmap()
    upm = f['head'].unitsPerEm
    k = size / upm
    x = 0
    parts = []
    for ch in word:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (k, 0, 0, -k, x, 0)))
        parts.append(pen.getCommands())
        x += gs[g].width * k
    asc = f['OS/2'].sCapHeight * k if hasattr(f['OS/2'], 'sCapHeight') else 0.7 * size
    return ' '.join(parts), x, asc


def wordmark_svg(text_color, c1, c2, font):
    size = 120
    d, width, cap = text_path('Laudo', font, size)
    mh = cap * 1.0           # mark height ~ cap height
    sc = mh / MARK_VB[3]
    mw = MARK_VB[2] * sc
    gap = size * 0.22
    pad = size * 0.12
    W = pad + mw + gap + width + pad
    H = size * 1.25
    base = H * 0.74
    mx, my = pad, base - cap - (mh - cap) / 2
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.1f} {H:.1f}" width="{W:.0f}" height="{H:.0f}">'
            f'<g transform="translate({mx:.2f} {my:.2f}) scale({sc:.4f}) translate({-MARK_VB[0]} {-MARK_VB[1]})">{strokes(c1, c2)}</g>'
            f'<path transform="translate({pad + mw + gap:.2f} {base:.2f})" d="{d}" fill="{text_color}"/></svg>')


def save(name, svg):
    open(os.path.join(OUT, name), 'w').write(svg)


def png(svg, name, size, bg=None):
    data = cairosvg.svg2png(bytestring=svg.encode(), output_width=size[0], output_height=size[1], background_color=bg)
    open(os.path.join(OUT, name), 'wb').write(data)


serif = os.path.join(FONTS, 'instrument-serif-latin-400-normal.woff')

# Masters
save('mark.svg', mark_svg(LAV, SAGE))
save('mark-on-light.svg', mark_svg(LAV_D, SAGE_D))
save('mark-white.svg', mark_svg('#FFFFFF', '#FFFFFF'))
save('mark-black.svg', mark_svg('#000000', '#000000'))
save('mark-lavender.svg', mark_svg(LAV, LAV))
save('wordmark-on-dark.svg', wordmark_svg(MIST, LAV, SAGE, serif))
save('wordmark-on-light.svg', wordmark_svg(NIGHT, LAV_D, SAGE_D, serif))
save('app-icon.svg', tile_svg(1024, w=2.2, pad=1.0, rx=7))
# Favicon: heavier strokes, a little bigger, so the arcs survive at 16 px.
fav = tile_svg(32, w=3.0, pad=1.0, rx=7)
save('favicon.svg', fav)

# PNG sizes
for s in (16, 32, 48):
    png(fav, f'favicon-{s}.png', (s, s))
icons = [Image.open(os.path.join(OUT, f'favicon-{s}.png')) for s in (16, 32, 48)]
icons[2].save(os.path.join(OUT, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)], append_images=icons[:2])
app = tile_svg(1024, w=2.2, pad=1.0, rx=7)
for s in (1024, 512, 192):
    png(app, f'app-icon-{s}.png', (s, s))
# Apple and profile avatars: square, full bleed (the platform rounds or circles it).
square = tile_svg(1024, w=2.2, pad=0.9, rx=0)
png(square, 'apple-touch-icon.png', (180, 180))
for s, who in ((400, 'x-github'), (640, 'telegram'), (1024, 'discord')):
    png(square, f'avatar-{s}-{who}.png', (s, s))
# Wordmarks as PNG for places that need raster
for n in ('wordmark-on-dark', 'wordmark-on-light'):
    svg = open(os.path.join(OUT, n + '.svg')).read()
    w = 1200
    import re
    vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]
    png(svg, n + '.png', (w, int(w * vb[3] / vb[2])))
for n, bg in (('mark', None), ('mark-on-light', None)):
    png(open(os.path.join(OUT, n + '.svg')).read(), n + '-1024.png', (1024, int(1024 * MARK_VB[3] / MARK_VB[2])))
print('ok')
