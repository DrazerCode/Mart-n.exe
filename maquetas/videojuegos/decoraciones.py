"""Las decoraciones de la Vitrina: el accesorio de cada consola, su edición especial y los adornos.

    python3 decoraciones.py ../../frontend/img/vitrina     las hojas (cuadros uno debajo del otro)
    python3 decoraciones.py <carpeta> hoja                 además hoja.png, con todo, para revisarlo

accesorio-<consola>.png y especial-<consola>.png; los adornos, con su nombre. Dónde va cada uno y con
cuántos juegos se gana está en frontend/js/videojuegos/vitrina.js. Pide pillow."""
import sys, os, math
sys.dont_write_bytecode = True
import consolas as c
from PIL import Image
def nuevo(w, h):
    o = c.L(); o.im = Image.new('RGBA', (w, h)); o.d = c.ImageDraw.Draw(o.im); return o
P = {}
def pieza(id, w, h):
    def dec(f): P[id] = lambda k: f(nuevo(w, h), k).im; return f
    return dec
# ---------- Accesorios: caben delante de su consola ----------
@pieza('accesorio-snes', 22, 11)
def _(o, k):
    o.e(0,1,10,10,'#D6D3DA').e(12,1,10,10,'#D6D3DA').r(5,2,12,7,'#D6D3DA').r(5,2,12,1,'#F1EFF4').cruz(3,4,'#2A2831').r(9,6,2,1,'#6E6978').r(12,6,2,1,'#6E6978')
    return o.r(17,3,1,1,'#8F82C4').r(15,5,1,1,'#8F82C4').r(19,5,1,1,'#5A4B9A').r(17,7,1,1,'#5A4B9A')
@pieza('accesorio-n64', 22, 16)
def _(o, k):
    g='#A9ACB4'; o.r(1,1,20,7,g).r(1,1,20,1,'#D3D5DB').r(0,2,5,11,g).r(17,2,5,11,g).r(9,2,4,14,g).r(0,12,5,1,'#7C7F88').r(17,12,5,1,'#7C7F88').r(9,15,4,1,'#7C7F88')
    o.cruz(2,3,'#4A4C54').r(10,8,2,2,'#4A4C54').r(10,4,2,1,'#C2412F')
    return o.r(18,2,1,1,'#F2C93C').r(17,3,1,1,'#F2C93C').r(19,3,1,1,'#F2C93C').r(18,4,1,1,'#F2C93C').r(15,5,1,1,'#3F8F4A').r(16,6,1,1,'#3465A8')
def cartucho(o, x, cuerpo, luz, et, det):
    return o.r(x,1,9,10,cuerpo).r(x,1,9,1,luz).r(x+1,3,7,5,et).r(x+2,4,3,3,det).r(x+3,10,3,1,'#1B1C1F')
@pieza('accesorio-gba', 22, 11)
def _(o, k): cartucho(o,0,'#C2412F','#E46A54','#F2C97A','#8E2C20'); return cartucho(o,11,'#3F8F6A','#6FBF97','#BFE6D2','#1E5A40')
@pieza('accesorio-gb', 14, 13)
def _(o, k): return o.r(1,1,12,12,'#A5A298').r(1,1,12,1,'#C9C6BC').r(3,4,8,6,'#E4E1D8').r(4,5,4,3,'#4E6B28').r(8,7,2,2,'#A3275B').r(4,11,6,1,'#77746B')
@pieza('accesorio-switch', 22, 15)
def _(o, k):
    n='#2B2C31'; o.e(0,1,9,14,n).e(13,1,9,14,n).r(4,1,14,9,n).r(5,1,12,1,'#55575F').e(4,3,3,3,'#6E7078').e(13,6,3,3,'#6E7078').cruz(7,6,'#A9A598')
    return o.r(17,2,1,1,'#E46A54').r(19,4,1,1,'#F2C93C').r(17,6,1,1,'#5FBF8A').r(15,4,1,1,'#7FA8E0').r(0,9,3,4,'#F0503F').r(19,9,3,4,'#2FB4D8')
def mando(o, g, luz, cruz, palancas):                # el de PlayStation, que casi no ha cambiado de forma
    o.e(0,1,9,12,g).e(13,1,9,12,g).r(4,1,14,7,g).r(5,1,12,1,luz).cruz(3,3,cruz).r(9,4,1,1,cruz).r(12,4,1,1,cruz)
    if palancas: o.r(7,6,3,3,palancas).r(12,6,3,3,palancas)
    return o.r(17,2,1,1,'#5FBF8A').r(19,4,1,1,'#E46A54').r(17,6,1,1,'#7FA8E0').r(15,4,1,1,'#E08AB8')
@pieza('accesorio-psx', 22, 14)
def _(o, k): return mando(o, '#C9C9CC', '#E9E9EB', '#55555A', None)
@pieza('accesorio-ps2', 22, 14)
def _(o, k): return mando(o, '#33353E', '#5F636F', '#A9ADB6', '#0B0B0E')
@pieza('accesorio-ps3', 22, 14)
def _(o, k): return mando(o, '#5B606C', '#8A8F9C', '#D8DBE2', '#22242A').r(10,2,2,1,'#5CD65C' if k != 3 else '#3C9A3C')
@pieza('accesorio-ps4', 22, 14)
def _(o, k): return mando(o, '#3A4458', '#5E6C88', '#C9CFDC', '#14161C').r(8,2,6,3,'#232A38').r(8,1,6,1,('#3FA9F5','#7FC8FA','#3FA9F5','#2A78B4')[k])
@pieza('accesorio-ps5', 9, 13)
def _(o, k):                                         # un juego en su caja
    o.r(0,0,9,13,'#F1F2F4').r(0,0,9,2,'#17181C').r(1,3,7,9,'#3465A8').r(1,8,7,4,'#1E3860').e(3,4,3,3,'#F7DE50')
    return o.r(2,9,1,2,'#7FA8E0').r(4,8,1,3,'#7FA8E0').r(6,10,1,1,'#7FA8E0')
@pieza('accesorio-nes', 20, 10)
def _(o, k):
    o.r(0,1,20,9,'#C8C4B9').r(0,1,20,1,'#ECE9DF').r(1,3,18,6,'#2E2C2A').cruz(3,4,'#C8C4B9').r(8,6,2,1,'#8C887E').r(11,6,2,1,'#8C887E')
    return o.r(14,5,2,2,'#D8402F').r(17,5,2,2,'#D8402F')
@pieza('accesorio-gc', 22, 14)
def _(o, k):
    b='#7D73C8'; o.e(0,1,9,12,b).e(13,1,9,12,b).r(4,1,14,8,b).r(5,1,12,1,'#A9A1E4').e(2,3,4,4,'#D4D3DE').cruz(6,7,'#D4D3DE').e(16,3,3,3,'#3FAF8A').r(15,6,1,1,'#E46A54').r(19,3,1,2,'#D4D3DE')
    return o.e(13,7,3,3,'#F2C93C').r(10,4,2,1,'#D4D3DE')
@pieza('accesorio-wii', 10, 16)
def _(o, k):                                         # el nunchuk
    o.e(0,2,10,8,'#F4F4F2').r(2,7,6,8,'#F4F4F2').r(3,15,4,1,'#B5B9BB').r(8,8,1,6,'#C9CCCE').e(3,4,4,4,'#A9ADB0').r(4,5,2,2,'#7E8285')
    return o.r(4,0,1,2,'#A9ADB0').r(5,0,3,1,'#A9ADB0')
@pieza('accesorio-wiiu', 16, 12)
def _(o, k):                                         # un disco apoyado en su caja
    o.r(0,0,9,12,'#2F8FB8').r(0,0,9,2,'#7FD4F2').r(1,4,7,6,'#D9EEF5').e(5,1,11,11,'#D8DBE2').e(6,2,9,9,'#B9BDC9')
    return o.e(9,5,3,3,'#51465D').r(*[(7,3),(12,3),(13,8),(8,9)][k],2,1,'#FFFFFF')
@pieza('accesorio-switch2', 22, 15)
def _(o, k):
    n='#3A3C45'; o.e(0,1,9,14,n).e(13,1,9,14,n).r(4,1,14,9,n).r(5,1,12,1,'#6E717C').e(4,3,3,3,'#3FA9D8').e(13,6,3,3,'#F0503F').cruz(7,6,'#C9CCD4')
    return o.r(17,2,1,1,'#C9CCD4').r(19,4,1,1,'#C9CCD4').r(17,6,1,1,'#C9CCD4').r(15,4,1,1,'#C9CCD4').r(10,3,1,1,'#C9CCD4')
@pieza('accesorio-gbc', 22, 11)
def _(o, k): cartucho(o,0,'#E0B52E','#F7DE70','#7A5BC0','#F7DE50'); return cartucho(o,11,'#9FB4C4','#CFE0EA','#3F8FC0','#D9F1FF')
@pieza('accesorio-nds', 17, 10)
def _(o, k):                                         # una tarjeta y el lápiz
    o.r(0,1,9,9,'#4A4E56').r(0,1,9,1,'#7C828C').r(1,3,7,5,'#F2C97A').r(3,4,3,3,'#C2412F')
    for i in range(7): o.r(10+i,8-i,1,2,'#E46A54' if i < 5 else '#F1F3F5')
    return o
@pieza('accesorio-3ds', 21, 10)
def _(o, k):
    o.r(0,1,9,9,'#E9EBEE').r(0,1,9,1,'#FFFFFF').r(8,0,2,3,'#E9EBEE').r(1,3,7,5,'#3F8F4A').r(3,4,3,3,'#F7DE50')
    return o.r(11,1,9,9,'#E9EBEE').r(11,1,9,1,'#FFFFFF').r(19,0,2,3,'#E9EBEE').r(12,3,7,5,'#3465A8').r(14,4,3,3,'#E46A54')
@pieza('accesorio-psp', 14, 13)
def _(o, k):                                         # el disco UMD
    o.e(0,0,14,13,'#D8DBE2').r(0,6,14,5,'#D8DBE2').r(1,11,12,2,'#A9ADB6').e(2,2,9,9,'#8FA3C4').e(5,5,3,3,'#D8DBE2')
    return o.r(*[(3,4),(8,3),(9,8),(4,9)][k],1,1,'#FFFFFF').r(11,3,2,5,'#4A7FB5')
@pieza('accesorio-vita', 12, 14)
def _(o, k): return o.r(0,0,12,14,'#3465A8').r(0,0,12,3,'#7FA8E0').r(0,0,1,14,'#7FA8E0').r(2,4,9,9,'#F4E5C5').r(4,6,5,4,'#C2412F').r(5,10,3,2,'#24221A').r(2,1,4,1,'#FFFFFF')
# ---------- Adornos de toda la vitrina ----------
@pieza('luces', 155, 9)                               # se repite a lo ancho: son cinco ampolletas
def _(o, k):
    col = ('#F2C93C','#E46A54','#7FD4F2','#8FD07A','#D9A6DC')
    for x in range(155):
        y = round(3*math.sin((x%31)/31*math.pi)); o.r(x,y,1,1,'#2A2431')
        if x%31 == 15:
            i = x//31; on = i != (k*2) % 5
            o.r(x-1,y+1,3,4,col[i] if on else '#7A6B86').r(x,y+2,1,1,'#FFFFFF' if on else '#9A8CA6')
    return o
@pieza('corazones', 34, 10)
def _(o, k):
    for i in range(3):
        x=i*12; llena=i<2 or k%2==0; f='#D8402F' if llena else '#5A3A44'
        for y,(a,b) in enumerate(((1,8),(0,9),(0,9),(1,8),(2,7),(3,6),(4,5))): o.r(x+a,y+1,b-a,1,f)
        o.r(x+4,1,1,1,'#51465d').r(x+2,2,2,1,'#FF9A8A' if llena else '#7A5560')
    return o
@pieza('planta', 18, 27)
def _(o, k):
    d=(0,0,1,1)[k]
    for x,y,l in ((8,4,14),(4,8,10),(12,7,11)): o.r(x+(d if y<7 else 0),y,1,l,'#3F6B2E')
    for x,y in ((6,2),(9,4),(2,6),(5,9),(11,5),(13,8),(7,10),(10,12)): o.e(x+(d if y<8 else 0),y,4,3,'#6FA84F').r(x+1+(d if y<8 else 0),y,2,1,'#A3D07A')
    return o.r(4,18,10,2,'#C9713F').r(5,20,8,7,'#A8542E').r(5,20,2,7,'#C9713F')
@pieza('trofeo', 18, 25)
def _(o, k):
    o.r(3,2,12,8,'#DAA339').r(4,10,10,2,'#DAA339').r(6,12,6,2,'#B5820A').r(8,14,2,4,'#B5820A').r(5,18,8,2,'#DAA339').r(3,20,12,5,'#573A25').r(5,22,8,1,'#DAA339')
    o.r(0,3,3,1,'#DAA339').r(0,3,1,5,'#DAA339').r(1,7,3,1,'#DAA339').r(15,3,3,1,'#DAA339').r(17,3,1,5,'#DAA339').r(14,7,3,1,'#DAA339').r(3,2,12,1,'#F7DE50')
    return o.r(5,4,2,5,'#F7DE50').r(*[(13,1),(4,8),(14,9),(9,5)][k],1,1,'#FFFFFF')
@pieza('neon', 46, 17)
def _(o, k):
    a='#FF7AC8' if k!=3 else '#8A4A72'; b='#7FE4F2'
    o.r(1,0,44,1,b).r(1,16,44,1,b).r(0,1,1,15,b).r(45,1,1,15,b)
    L={'P':'111,101,111,100,100','L':'100,100,100,100,111','A':'111,101,111,101,101','Y':'101,101,111,010,010'}
    for i,ch in enumerate('PLAY'):
        for y,f in enumerate(L[ch].split(',')):
            for x,p in enumerate(f):
                if p=='1': o.r(5+i*8+x*2,3+y*2,2,2,a)
    return o.g([(38,4),(42,8),(38,12)],b)
@pieza('cubo', 13, 13)
def _(o, k):
    y=(0,0,1,1)[k]; o.r(1,1,11,11,'#E0A030').r(1,1,11,1,'#F7D060').r(1,1,1,11,'#F7D060').r(1,11,11,1,'#8A5A10').r(11,1,1,11,'#8A5A10')
    return o.r(4,3,5,1,'#FFF6D8').r(8,4,1,3,'#FFF6D8').r(6,6,2,1,'#FFF6D8').r(6,7,1,1,'#FFF6D8').r(6,9,1,1,'#FFF6D8' if y==0 else '#F7D060')
# ---------- Ediciones especiales: la misma consola con otros colores ----------
ESPECIAL = {
 'nes': {'#D9D6CC':'#F1E8D4','#ECE9DF':'#FFFBF0','#B4B0A5':'#C9B98F','#C8C4B9':'#E8D9B4','#E4E1D7':'#FFF3D0','#8C887E':'#A8322A','#6F6B62':'#7E1E18','#5C5850':'#5E1510','#B7B3A8':'#C2412F'},
 'snes': {'#BDB9C4':'#4F9A86','#E2E0E6':'#A5DBCB','#86828F':'#2C6455','#A29EAB':'#3D7F6E','#D6D3DA':'#6BB5A1','#EAE8ED':'#C4EBDF'},
 'n64': {'#3A3B40':'#C9982E','#5A5C63':'#F2CC6A','#232428':'#8A6412','#46484E':'#DDB04A'},
 'gc': {'#6A5FA8':'#D9822E','#8C82C6':'#F2AC62','#4A417F':'#9C5516','#7D73B8':'#E59845','#3A3560':'#7A3F0E','#2B2550':'#4A2508'},
 'wii': {'#F4F4F2':'#C8322A','#FFFFFF':'#EE7468','#E3E5E6':'#A8241E','#D9DCDD':'#DD5448','#C9CCCE':'#8A1A15','#B5B9BB':'#7A1512'},
 'wiiu': {'#1C1D21':'#E9EBEE','#26272C':'#F4F4F2','#4A4C54':'#FFFFFF','#55575F':'#FFFFFF','#5A5C63':'#8A8F96','#101114':'#B5B9BB'},
 'switch': {'#2FB4D8':'#F2C93C','#7FD8EE':'#FBE58C','#1C7C98':'#B8901A','#F0503F':'#7A5BC0','#FF8A7A':'#A68FE0','#A82E22':'#503A88'},
 'switch2': {'#2B2C31':'#E9EBEE','#55575F':'#FFFFFF','#131417':'#B5B9BB'},
 'gb': {'#C9C6BC':'#C2352B','#E4E1D8':'#EE6A5C','#97948A':'#7E1E18'},
 'gbc': {'#7D4FA3':'#E8B92A','#A67BC9':'#FBE07A','#573378':'#A67C10','#3A2352':'#5E4508'},
 'gba': {'#5B55A6':'#D98AA8','#827CC8':'#F2B8CC','#3C3778':'#A3587A'},
 'nds': {'#D9DCE0':'#3E6FB0','#F1F3F5':'#7FA8E0','#A3A8AE':'#284A7A','#8A8F96':'#1E3860','#6C7178':'#D9E4F5'},
 '3ds': {'#2F9DA8':'#C2352B','#5CC3CC':'#EE6A5C','#1E6C75':'#7E1E18'},
 'psx': {'#BDBDBF':'#4A7FB5','#DADADC':'#7FB0DE','#8A8A8E':'#2F5680','#CDCDD0':'#6A9ACB'},
 'ps2': {'#1D1E24':'#B9BDC9','#2B2D35':'#D3D6DF','#474A55':'#F1F2F6','#0B0B0E':'#7C818F','#3A3C45':'#5B606C'},
 'ps3': {'#17181C':'#E4E6EB','#22242A':'#F4F5F8','#50535E':'#9AA0AE','#3A3D46':'#FFFFFF','#08080A':'#8A8F9C','#A9ADB6':'#C4C8D2'},
 'ps4': {'#212227':'#C9A24A','#2B2C32':'#DDB866','#3A3C44':'#EBCB80','#4A4C54':'#FBE6B0','#0D0D10':'#7A5C1C'},
 'ps5': {'#F1F2F4':'#B32A3C','#C4C8CE':'#7E1626','#DDE0E4':'#D0485A'},
 'psp': {'#1F2024':'#E9EBEE','#4A4C54':'#FFFFFF','#0E0F11':'#9AA0AE','#55585F':'#8A8F96'},
 'vita': {'#1B1C20':'#2F6FB8','#5A5C66':'#7FB0E8','#0B0B0D':'#173E6C'},
}
rgb = lambda h: tuple(int(h[i:i+2], 16) for i in (1, 3, 5))+(255,)
def especial(id, k):
    im = c.A[id](k).im; t = {rgb(a): rgb(b) for a, b in ESPECIAL[id].items()}
    im.putdata([t.get(p, p) for p in im.getdata()]); return im
for id in ESPECIAL: P['especial-'+id] = lambda k, id=id: especial(id, k)

if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for id, f in P.items():
        cs = [f(k) for k in range(4)]
        im = Image.new('RGBA', (cs[0].width, cs[0].height*4))
        for k, x in enumerate(cs): im.paste(x, (0, k*x.height))
        im.save(f'{sys.argv[1]}/{id}.png', optimize=True)
    if len(sys.argv) > 2:
        t = Image.new('RGB', (7*60*4, 6*38*4), '#5A4F67')
        for i, id in enumerate(c.A):
            for y, q in ((0, c.A[id](0).im), (0, None), (3, P['especial-'+id](0))):
                if q is None: q = P['accesorio-'+id](0); x = 52+6-q.width; yy = 36-q.height
                else: x, yy = 0, 0
                q = q.resize((q.width*4, q.height*4), 0); t.paste(q, ((i%7*60+x)*4, ((i//7+y)*38+yy)*4), q)
        t.save(f'{sys.argv[1]}/hoja.png')
