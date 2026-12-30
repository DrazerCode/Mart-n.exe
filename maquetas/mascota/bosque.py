"""El fondo de bosque en píxel (la casa del chucao): python3 bosque.py <salida.png>"""
import sys, random
from PIL import Image, ImageDraw
random.seed(7); W, H = 320, 116
im = Image.new('RGB', (W, H), '#1B2A24'); d = ImageDraw.Draw(im)
for i, c in enumerate(['#22352A', '#294030', '#2F4A34']): d.rectangle([0, 34+i*16, W, H], fill=c)
for x in range(W):  # el paso de una franja a otra, punteado
    for y0, c in ((33, '#22352A'), (49, '#294030'), (65, '#2F4A34')):
        if x % 2 == 0: im.putpixel((x, y0), tuple(int(c[k:k+2], 16) for k in (1, 3, 5)))
def tronco(x, w, c, luz):
    d.rectangle([x, 0, x+w, 96], fill=c); d.rectangle([x, 0, x+max(0, w//5), 96], fill=luz)
    for _ in range(w*2): y = random.randrange(0, 92); xx = x+random.randrange(1, w); d.line([xx, y, xx, y+random.randrange(2, 6)], fill=luz)
for x in range(4, W, 23): tronco(x+random.randrange(-5, 6), random.randrange(3, 6), '#1C2E25', '#203329')
for x, w in ((18, 13), (92, 9), (226, 10), (284, 15)): tronco(x, w, '#2B2A1C', '#3A3823')
def helecho(x, y, l, c, luz):
    for s in (-1, 1):
        for k in range(3):
            for t in range(l):
                xx = x+s*round(t*(.55+.3*k)); yy = y-round((l*(1.0-.28*k))*(1-((t-l*.55)/(l*.55))**2)*.8)
                d.line([xx, yy, xx, yy+2+(t % 3)], fill=luz if t % 3 == 0 else c)
for x in range(-4, W+8, 26):
    xx = x+random.randrange(-6, 7)
    if 118 < xx < 204: continue
    helecho(xx, 98, random.randrange(11, 19), '#3D5426', '#566F33')
d.rectangle([0, 97, W, H], fill='#4C5E2B')
for x in range(W):
    h = random.choice((0, 0, 1, 2)); d.line([x, 97-h, x, 97], fill='#5F7436')
    for _ in range(3):
        y = random.randrange(100, H); im.putpixel((x, y), random.choice(((61, 78, 34), (95, 116, 54), (72, 57, 36))))
d.rectangle([0, 109, W, H], fill='#48392A')
for _ in range(260): im.putpixel((random.randrange(W), random.randrange(110, H)), random.choice(((90, 71, 50), (57, 44, 32))))
im.save(sys.argv[1], optimize=True)
