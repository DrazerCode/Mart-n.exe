"""Muestra animada para revisar un baile o un accesorio en todas las mascotas a la vez, antes de llevarlo a la app.

    python3 muestra.py <salida.gif> <animación> [accesorio ...]
    python3 muestra.py punk.gif punk
    python3 muestra.py boina.gif quieto boina bufanda

También deja un PNG con los 8 cuadros en fila, para revisarlos uno por uno. Pide numpy y pillow."""
import sys
sys.dont_write_bytecode = True
import sprites as s, perras as p
from PIL import Image

FONDO = '#151E05'  # el de la barra lateral, oscura en los dos modos
P = 6              # píxeles de pantalla por punto

def mascotas():
    """nombre → (función que la dibuja, sus colores propios). Una mascota nueva se agrega aquí."""
    m = {'maqui': (s.adulto, {})}
    for q in p.PELAJE: m[q] = (lambda q: lambda **c: p.perra(q, **c))(q), p.PELAJE[q]
    try:
        import juanito as j
        m['juanito'] = (j.juanito, j.COLORES)
    except ImportError: pass
    return m

def pintar(cuadro, propios):
    tinta = {**s.RGBA, **{k: tuple(int(v[i:i+2], 16) for i in (1, 3, 5)) + (255,) for k, v in propios.items()}}
    im = Image.new('RGB', (s.W, s.H), FONDO)
    for y in range(s.H):
        for x in range(s.W):
            if cuadro[y, x] != '.': im.putpixel((x, y), tinta[str(cuadro[y, x])][:3])
    return im.resize((s.W*P, s.H*P), Image.NEAREST)

def hojas():
    """nombre → (sus cuadros de cría, sus colores propios)."""
    h = {'maqui': (s.HOJA, {})}
    for q in p.PELAJE: h[q] = p.hoja(q), p.PELAJE[q]
    import juanito as j
    h['juanito'] = j.hoja(), j.COLORES
    return h

def crias(salida, animacion):
    """Arriba la cría y abajo la joven, en las cuatro mascotas: python3 muestra.py ritmo.gif crias ritmo"""
    todas, w, h = hojas(), s.W*P, s.H*P
    filas = [[[pintar(c, propios) for c in cuadros[f'{e}-{animacion}']] for cuadros, propios in todas.values()] for e in ('polluelo', 'volanton')]
    gif = []
    for k in range(s.N):
        im = Image.new('RGB', (w*len(todas), h*2), FONDO)
        for y, fila in enumerate(filas):
            for x, f in enumerate(fila): im.paste(f[k], (x*w, y*h))
        gif.append(im)
    gif[0].save(salida, save_all=True, append_images=gif[1:], duration=round(s.MS[f'polluelo-{animacion}']/s.N), loop=0, disposal=1)
    tira = Image.new('RGB', (w*s.N, h*8), FONDO)
    for i, f in enumerate(filas[0]+filas[1]):
        for k, im in enumerate(f): tira.paste(im, (k*w, i*h))
    tira.save(salida.rsplit('.', 1)[0] + '.png')

def main(salida, animacion, *ropa):
    if animacion == 'crias': return crias(salida, *ropa)
    if animacion not in s.C: sys.exit(f'No existe «{animacion}». Hay: {", ".join(s.C)}')
    for r in ropa:
        if r not in s.ROPA: sys.exit(f'No existe «{r}». Hay: {", ".join(s.ROPA)}')
    cuadros = s.C[animacion]
    if len(cuadros) != s.N: sys.exit(f'«{animacion}» tiene {len(cuadros)} cuadros y deben ser {s.N}')
    def puesta(quien):  # Juanito lleva su gorro verde si nada le ocupa la cabeza
        return ('gorro',)*(quien == 'juanito' and all(s.SITIO[r] != 'cabeza' for r in ropa)) + ropa
    filas = [[pintar(s.sobre(dibuja(**c), *[dibuja(**c, ropa=r) for r in puesta(q)]), propios) for c in cuadros] for q, (dibuja, propios) in mascotas().items()]
    w, h = s.W*P, s.H*P
    gif = []
    for k in range(s.N):
        im = Image.new('RGB', (w*len(filas), h), FONDO)
        for i, f in enumerate(filas): im.paste(f[k], (i*w, 0))
        gif.append(im)
    gif[0].save(salida, save_all=True, append_images=gif[1:], duration=round(s.MS[animacion]/s.N), loop=0, disposal=1)
    tira = Image.new('RGB', (w*s.N, h*len(filas)), FONDO)
    for i, f in enumerate(filas):
        for k, im in enumerate(f): tira.paste(im, (k*w, i*h))
    tira.save(salida.rsplit('.', 1)[0] + '.png')

if __name__ == '__main__':
    if len(sys.argv) < 3: sys.exit(__doc__)
    main(*sys.argv[1:])
