"""Los adornos del rincón, en píxel. Cada uno es una función que dibuja su cuadro k (de 0 a 7).

    python3 adornos.py <carpeta>                              las hojas, para frontend/img/adornos/
    python3 adornos.py muestra <carpeta> <mascota> <adorno>…  un GIF y un PNG con el rincón armado

Un punto de adorno son 4 píxeles de pantalla, como el bosque (el rincón mide 93 × 78 puntos). Una hoja
trae los cuadros uno debajo del otro, o uno solo si no se mueve. Sitios: fondo, suelo, colgado y
ambiente. Uno nuevo: su función aquí, su hoja y su línea en frontend/js/mascota/adornos.js.
Pide numpy y pillow (sprites.py)."""
import sys, os, random, math
from PIL import Image, ImageDraw
sys.dont_write_bytecode = True
import sprites as s
C = dict(s.COLOR)
C.update({'1':'#2A2620','2':'#3A352C','3':'#4A4338','4':'#6B6253','5':'#A9A598','6':'#D8D3C4','7':'#1F3A4A','8':'#3E6A7E','9':'#7FB0C0'})
class L:
    def __init__(o, w, h): o.im = Image.new('RGBA', (w, h)); o.d = ImageDraw.Draw(o.im)
    def r(o, x, y, w, h, c): o.d.rectangle([x, y, x+w-1, y+h-1], fill=C[c]); return o
    def l(o, x0, y0, x1, y1, c): o.d.line([x0, y0, x1, y1], fill=C[c]); return o
    def p(o, x, y, c):
        if 0 <= x < o.im.width and 0 <= y < o.im.height: o.im.putpixel((int(x), int(y)), s.RGBA.get(c) or tuple(int(C[c][i:i+2], 16) for i in (1,3,5))+(255,))
        return o
    def m(o, x, y, mapa):
        for f, fila in enumerate(mapa.strip('\n').split('\n')):
            for c, k in enumerate(fila):
                if k not in '. ': o.p(x+c, y+f, k)
        return o
    def disco(o, cx, cy, rad, c):
        for y in range(o.im.height):
            for x in range(o.im.width):
                if (x-cx)**2+(y-cy)**2 <= rad*rad: o.p(x, y, c)
        return o
A = {}
def adorno(id, nombre, sitio):
    def dec(f): A[id] = (nombre, sitio, f); return f
    return dec
# ---------- Suelo ----------
@adorno('ampli', 'Amplificador', 'suelo')
def _(k):
    o = L(20, 26).r(1,0,18,8,'2').r(0,8,20,17,'1').r(1,1,18,1,'3').r(2,3,16,4,'a').r(2,3,16,1,'x')
    for x in (4,7,10,13): o.r(x,5,1,1,'K')
    o.p(16,5,'s' if k%4<2 else 'R').r(2,10,16,13,'3')
    for y in range(10,23):
        for x in range(2,18):
            if (x+y)%2: o.p(x,y,'2')
    for cx,cy in ((6,13),(13,13),(6,19),(13,19)): o.disco(cx,cy,2.3,'1').p(cx,cy,'4')
    return o.r(1,25,3,1,'K').r(16,25,3,1,'K').im
@adorno('tocadiscos', 'Tocadiscos', 'suelo')
def _(k):
    o = L(22, 24).r(0,11,22,10,'b').r(0,11,22,1,'B').r(0,20,22,1,'d').r(1,21,2,3,'t').r(19,21,2,3,'t')
    for i,c in enumerate('RaZPvsxDjGIO'): o.r(2+int(i*1.5),13,1,7,c)
    o.r(1,7,20,4,'d').r(1,7,20,1,'F').r(3,5,12,2,'K').r(3,5,12,1,'2').r(8,5,2,1,'s')
    o.r(4+(k%4)*3,5,1,1,'5')
    return o.r(18,2,1,5,'5').l(14,4,18,2,'5').im
@adorno('vinilos', 'Cajón de vinilos', 'suelo')
def _(k):
    o = L(20, 18)
    for i,(c,t) in enumerate(zip('RxPavZsDG',(3,1,4,2,0,3,1,4,2))): o.r(1+i*2,t,2,14-t,c)
    o.r(3,4,7,8,'P').r(4,5,5,5,'a').r(5,6,3,3,'s')
    o.r(0,9,20,9,'B').r(0,9,20,1,'F').r(0,13,20,1,'d').r(0,17,20,1,'d').r(7,10,6,2,'n')
    return o.im
@adorno('guitarra', 'Guitarra en su atril', 'suelo')
def _(k):
    o = L(16, 30).l(3,29,8,18,'5').l(13,29,8,18,'5')
    o.m(2,11,"""
...RRRRRR...
..RsRRRRRR..
..RsRRRRRR..
...RRRRRR...
...RRKKRR...
..RRRKKRRR..
.RRsRRRRRRR.
.RsRRRRRRRR.
.RsRRGGRRRR.
.RRRRRRRRRR.
.SRRRRRRRRS.
..SSRRRRSS..
....SSSS....""")
    o.r(7,2,2,13,'n').r(6,0,4,3,'t')
    for y in (4,7,10): o.r(7,y,2,1,'l')
    return o.r(5,0,1,1,'5').r(10,0,1,1,'5').r(5,2,1,1,'5').r(10,2,1,1,'5').im
@adorno('bateria', 'Batería', 'suelo')
def _(k):
    o = L(24, 24).l(3,4,3,23,'5').l(20,3,20,23,'5').r(0,4 if k%4 else 3,7,1,'a').r(17,3,7,1,'a').r(1,5 if k%4 else 4,5,1,'A').r(18,4,5,1,'A')
    o.r(5,8,6,5,'R').r(5,8,6,1,'x').r(12,8,6,5,'R').r(12,8,6,1,'x').r(5,12,6,1,'S').r(12,12,6,1,'S')
    o.disco(11.5,17.5,6.4,'S').disco(11.5,17.5,5.4,'x').disco(11.5,17.5,2,'R')
    return o.r(4,23,2,1,'5').r(18,23,2,1,'5').im
@adorno('arcade', 'Máquina de arcade', 'suelo')
def _(k):
    o = L(16, 30).r(1,0,13,30,'P').r(1,0,1,30,'D').r(13,0,1,30,'i').r(2,1,11,4,'a').m(3,2,"x.x.x.x.x\n.x.x.x.x.")
    o.r(2,6,11,10,'K').m(4,8,".v.v.v.\nvvvvvvv\n.v...v."); o.p(4+(k*2%7),14,'s').p(7,12,'e')
    o.r(0,17,16,3,'2').r(0,17,16,1,'4').r(3,15,1,3,'R').r(8,18,1,1,'s').r(10,18,1,1,'v').r(12,18,1,1,'a')
    return o.r(5,22,5,5,'i').r(6,24,1,1,'a').r(8,24,1,1,'a').im
@adorno('consola', 'Tele con consola', 'suelo')
def _(k):
    o = L(22, 26).l(8,0,11,4,'5').l(14,0,11,4,'5').r(2,4,18,13,'n').r(2,4,18,1,'N').r(4,6,11,9,'7')
    o.r(4,12,11,3,'v').r(6+(k//2)%4,10,2,2,'R').r(11,9,2,1,'a').r(5,7,3,1,'e').p(17,7,'5').p(17,10,'5')
    o.r(0,17,22,2,'b').r(1,19,2,7,'d').r(19,19,2,7,'d').r(6,21,10,3,'5').r(6,21,10,1,'6').r(9,20,4,1,'4').r(7,23,2,1,'P').r(13,23,2,1,'P').r(0,24,22,1,'d')
    return o.im
@adorno('letrero', 'Letrero de tocata', 'suelo')
def _(k):
    o = L(20, 26).r(2,6,2,20,'d').r(16,6,2,20,'d').r(0,2,20,15,'x').r(0,2,20,1,'e').r(0,16,20,1,'Q').r(1,3,18,5,'R')
    o.r(1,3,18,7,'R').m(4,4,"x.x.xxx.x.x\nx.x.x.x.x.x\nxxx.x.x..x.\nx.x.x.x..x.\nx.x.xxx..x.")
    o.m(8,11,"..KK\n..K.\nKKK.\nKKK.").r(2,11,5,1,'4').r(2,13,4,1,'4').r(13,11,5,1,'4').r(14,13,4,1,'4')
    return o.im
@adorno('fogata', 'Fogata', 'suelo')
def _(k):
    f = ["...s....\n..ss..s.\n.sass.s.\n.saassss\nssaxasas\nsaxxxaas\n.axxxxa.","....s...\n.s..ss..\n.s.sass.\nssssaas.\nsasaxass\nsaaxxxas\n.axxxxa."][k//2%2]
    return L(16,14).m(4,0,f).l(1,12,14,8,'d').l(1,8,14,12,'b').l(1,9,14,13,'d').l(1,13,14,9,'b').r(0,12,2,2,'5').r(14,12,2,2,'5').r(6,13,4,1,'4').im
@adorno('casa', 'Casita de perro', 'suelo')
def _(k):
    o = L(24, 22)
    o.r(3,9,18,13,'B')
    for y in (12,15,18,21): o.r(3,y,18,1,'b')
    for i in range(12): o.r(11-i,i-1 if i else 0,2+2*i,1,'R')
    for i in range(0,12): o.p(11-i,max(0,i-1),'s').p(12+i,max(0,i-1),'S')
    o.r(0,10,24,1,'S').r(8,13,8,9,'K').r(9,12,6,1,'K')
    return o.m(9,5,"u...u\nuuuuu\nu...u").im
@adorno('sillon', 'Sillón para escuchar', 'suelo')
def _(k):
    o = L(22, 18).r(3,0,16,11,'V').r(3,0,16,1,'M').r(0,6,5,10,'M').r(17,6,5,10,'M').r(0,6,5,1,'v').r(17,6,5,1,'v').r(5,10,12,5,'m').r(5,10,12,1,'v').r(5,15,12,1,'V')
    return o.r(7,4,7,6,'a').r(8,5,5,4,'A').r(1,16,2,2,'d').r(19,16,2,2,'d').im
@adorno('farol', 'Farol', 'suelo')
def _(k):
    return L(9,30).r(4,8,1,20,'4').r(2,28,5,2,'4').r(2,2,5,6,'x' if k%8 else 'a').r(3,3,3,4,'a').r(1,1,7,1,'4').r(3,0,3,1,'4').r(1,8,7,1,'4').im
# ---------- Fondo ----------
@adorno('campanil', 'El Campanil', 'fondo')
def _(k):
    o = L(16, 62).r(3,14,10,48,'6').r(3,14,2,48,'e').r(11,14,2,48,'5')
    for y in range(24,58,6): o.r(7,y,2,3,'4')
    o.r(2,13,12,1,'5').r(2,22,12,1,'5').r(5,15,6,6,'i').r(6,15,4,6,'x').r(7,17,1,2,'K').p(8,18,'K')
    o.r(4,8,8,5,'6').r(6,9,1,4,'i').r(9,9,1,4,'i').r(5,5,6,3,'5').r(6,3,4,2,'6').r(7,0,2,3,'5')
    return o.r(1,59,14,3,'5').im
@adorno('puente', 'Puente del Biobío', 'fondo')
def _(k):
    o = L(93, 30).r(0,20,93,10,'7')
    for i,(x,y,w) in enumerate(((3,23,9),(30,26,12),(62,23,8),(80,27,9),(16,28,6),(48,22,6))): o.r((x+[0,0,1,1,2,2,1,1][k])%93,y,w,1,'8')
    for x in range(4,93,14): o.r(x,12,3,12,'4').r(x,12,1,12,'5')
    o.r(0,9,93,3,'5').r(0,9,93,1,'6')
    o.r(0,0,93,1,'j').r(0,8,93,1,'j')   # la reja de fierro del puente ferroviario
    for x in range(93):
        t=x%16; o.p(x,t if t<9 else 16-t,'I'); 
        if x%8==0: o.r(x,0,1,9,'j')
    return o.im
@adorno('escenario', 'Escenario', 'fondo')
def _(k):
    o = L(84, 54).r(0,0,84,4,'2')
    for x in range(0,84,4): o.l(x,0,x+3,3,'4')
    for x in (0,80):
        o.r(x,0,4,54,'2')
        for y in range(4,54,4): o.l(x,y,x+3,y+3,'4')
    for i,(x,c) in enumerate(((12,'s'),(28,'a'),(44,'D'),(60,'v'),(72,'Z'))):
        o.r(x-2,4,5,3,'1').r(x-1,7,3,1,c)
        if (i+k//2)%3:
            for y in range(8,40):
                a=(y-8)//5+1
                for q in range(-a,a+1):
                    if (q+y)%3==0: o.p(x+q,y,c)
    return o.r(4,46,76,8,'d').r(4,46,76,1,'B').im
@adorno('araucaria', 'Araucaria', 'fondo')
def _(k):
    o = L(44, 66).r(20,10,4,56,'n').r(20,10,1,56,'N')
    for i,y in enumerate(range(4,34,5)):
        a=8+i*2 if i<5 else 15
        for x in range(-a,a+1):
            yy=y+3-round(5*(abs(x)/a)**2)+2
            o.r(22+x,yy,1,2,'M' if (x+i)%3 else 'v'); o.p(22+x,yy+2,'V')
            if abs(x)>a-3: o.p(22+x,yy-1,'M')
    return o.m(19,0,"..M...\n.MvM..\nMvMvM.\n.MVM..").im
@adorno('carpa', 'Carpa', 'fondo')
def _(k):
    o = L(48, 28)
    for y in range(28):
        a=round(y*.82); o.r(24-a,y,2*a+1,1,'a').r(24-a,y,max(1,round(a*.6)),1,'G')
        if y>8: b=round((y-8)*.42); o.r(28-b,y,2*b+1,1,'1')
    return o.r(23,0,3,1,'d').r(0,27,48,1,'A').r(25,23,7,3,'s').im
# ---------- Chiloé ----------
def agua(o, y, h, k):
    o.r(0,y,o.im.width,h,'7')
    for i in range(o.im.width//9): x=(i*23+[0,0,1,1,2,2,1,1][k])%(o.im.width-5); o.r(x,y+1+(i*3)%max(1,h-1),5,1,'8')
@adorno('palafitos', 'Palafitos de Castro', 'fondo')
def _(k):
    o = L(93, 40); agua(o,31,9,k)
    for x,w,alto,c,luz,som in ((0,17,13,'R','s','S'),(19,16,16,'a','x','A'),(37,18,12,'8','9','7'),(57,16,15,'M','v','V'),(75,18,13,'P','D','i')):
        y=25-alto
        for q in (1,w//2,w-2): o.r(x+q,25,1,10+(q%3),'d')
        o.r(x,25,w,2,'t').r(x+1,y,w-2,alto,c)
        for yy in range(y+2,25,3): o.r(x+1,yy,w-2,1,som)          # tejuelas
        for j in range(7): o.r(x+j,y-1-j,w-2*j,1,'4' if j else '3')
        o.r(x+3,y+4,4,4,'e').r(x+4,y+5,2,2,'x').r(x+w-7,y+5,4,alto-5,'n').p(x+w-4,y+9,'a')
        o.r(x+2,27,1,4,'d')
    return o.im
@adorno('iglesia', 'Iglesia de Castro', 'fondo')
def _(k):
    o = L(42, 58)
    o.r(8,34,26,24,'Y').r(8,34,26,1,'x').r(33,34,1,24,'X')
    for j in range(9): o.r(12+j,33-j,18-2*j,1,'Y' if j<8 else 'X')
    for x in (3,29):                                              # las dos torres
        o.r(x,28,10,30,'Y').r(x+9,28,1,30,'X').r(x-1,27,12,1,'x').r(x+1,18,8,9,'P').r(x+1,18,1,9,'D').r(x,17,10,1,'x').r(x+3,20,4,5,'K')
        o.r(x+2,12,6,5,'P').r(x+2,12,1,5,'D').r(x+3,7,4,5,'P').r(x+4,2,2,5,'D').r(x+4,0,1,3,'x')
        o.r(x+3,32,4,6,'P').r(x+4,33,2,5,'i').r(x+3,44,4,6,'P').r(x+4,45,2,5,'i').r(x,41,10,1,'X')
    o.disco(20.5,38,3.2,'P').disco(20.5,38,1.8,'Z')
    for x,h in ((14,8),(18,10),(24,8)): o.r(x,58-h,4 if x!=18 else 5,h,'P').r(x+1,59-h,2 if x!=18 else 3,h-1,'n')
    return o.r(13,44,16,1,'X').r(0,57,42,1,'5').im
@adorno('caleuche', 'El Caleuche', 'fondo')
def _(k):
    dy=[0,0,1,1,1,1,0,0][k]; o = L(42, 40)                        # chico y en lo alto: navega sobre la niebla
    for mx,h0,a in ((10,5,6),(20,0,8),(30,5,6)):
        o.r(mx,h0+dy,1,26-h0,'j')
        for t in range(2):
            for q in range(7 if a==8 else 6): o.r(mx-a//2-(1 if 1<q<5 else 0),h0+2+t*(9 if a==8 else 8)+q+dy,a+1,1,'9' if q%3 else 'Z')
    o.l(1,26+dy,10,8+dy,'I').l(30,8+dy,38,25+dy,'I').l(36,26+dy,41,23+dy,'j')
    o.r(1,26+dy,36,1,'Z')
    for q in range(6): o.r(1+q,27+q+dy,36-2*q+(1 if q<2 else 0),1,'9' if q==0 else 'I' if q%2 else '8')
    for i,x in enumerate(range(5,34,5)): o.r(x,29+dy,2,1,'x' if (i+k//2)%4 else 'a')
    for i,x in enumerate(range(0,40,8)): o.r((x+[0,0,1,1,2,2,1,1][k])%36,34+(i%2),7,1,'j').r((x+4-[0,0,1,1,2,2,1,1][k])%36,37+(i%2),5,1,'I')
    return o.im
@adorno('canon', 'Cañón de Ancud', 'suelo')
def _(k):
    o = L(24, 19)
    o.r(0,13,24,6,'4').r(0,13,24,1,'5')
    for x,y in ((5,14),(13,14),(20,14),(1,16),(9,16),(17,16)): o.r(x,y,1,2,'3')
    o.r(0,16,24,1,'3').r(3,10,10,3,'d').r(3,10,10,1,'B')
    for i in range(18): y=8-i//4; o.r(3+i,y-(2 if i<9 else 1),1,5 if i<9 else 4,'2').p(3+i,y-(2 if i<9 else 1),'5')
    o.r(20,1,2,6,'2').r(20,1,2,1,'5').r(1,7,2,2,'2').disco(6,11,2.3,'t').p(6,11,'l').disco(12,11,2.3,'t').p(12,11,'l')
    return o.im
@adorno('curanto', 'Curanto en hoyo', 'suelo')
def _(k):
    o = L(26, 28)
    for i, x in enumerate((5, 13, 20)):                            # el vapor
        for q in range(9):
            if (q+k) % 8 < 6: o.p(x+round(1.3*math.sin((q+k+i*3)*math.pi/4)), 9-q+(i % 2)*2, 'e' if q < 4 else '6')
    # las hojas de nalca, corridas hacia atrás
    o.m(0, 8, """
....vv..........vv........
..vvMvvv..vv..vvvMvv......
.vMvMvMvvvMvvvvMvMvMvv....
vvMMMMMvvMMMvvMMMMMMvMvv..
.vMVMVMMMMVMMMMVMVMMMMvvv.
.VMMVVMMVVVVMMMVVMMVMMMvV.
..VVVVVVVVVVVVVVVVVVVVVV..""")
    # lo de adentro: choritos, longaniza, papas, milcao y pollo
    o.r(3, 14, 20, 9, 'K')
    def chorito(x, y): o.m(x, y, ".ii..\niIkki\niakki\n.iii.")
    def papa(x, y): o.m(x, y, ".GG.\nGxGG\nGGGH\n.HH.")
    papa(6, 13); papa(14, 12); chorito(1, 15); chorito(18, 13)
    o.m(9, 14, "..ss..\n.sRRs.\nsR..Rs\nsR..RS\n.S..S.")
    o.m(5, 17, ".xxxx.\nxQxxQx\nxxxQxQ\n.QQQQ.")
    o.m(17, 17, ".BBB..\nBGBBb.\nBBBbee\n.bb.e.")
    chorito(11, 18)
    # las piedras calientes, alrededor
    for x, y, c in ((0, 19, '4'), (3, 21, '5'), (7, 22, '4'), (11, 22, '5'), (15, 22, '4'), (19, 21, '5'), (22, 19, '4')):
        o.m(x, y, f".{c}{c}.\n{c}6{c}{c}\n{c}{c}{c}{c}\n3{c}{c}3")
    for x in (6, 14, 21): o.p(x, 25 if x != 21 else 24, 's' if (k//2+x) % 2 else 'R')  # la brasa
    return o.im
@adorno('pinguinos', 'Pingüinos de Puñihuil', 'suelo')
def _(k):
    a = """
...iiii..
..iieiii.
..ieKeiKK
..iieiis.
..iiiei..
.iieeeei.
.iiKKKei.
iiieeKei.
iiieeeKi.
i.ieeeKi.
..ieeeei.
..iieei..
...aa.aa."""
    o = L(22, 20); b=[0,0,0,1,1,0,0,0][k]
    o.r(0,16,22,4,'4').r(1,15,19,1,'5').r(3,17,4,1,'5').r(13,18,5,1,'3')
    o.m(0,3,a)
    chico = a.strip('\n').split('\n'); m='\n'.join(f[::-1] for f in chico)
    return o.m(12,4+b,m).im
# ---------- Colgado ----------
def curva(x, n=93, vueltas=2, h=6): t=(x%(n/vueltas))/(n/vueltas); return round(4*h*t*(1-t))
@adorno('luces', 'Guirnalda de luces', 'colgado')
def _(k):
    o = L(93, 14)
    for x in range(93): o.p(x,1+curva(x),'4')
    for i,x in enumerate(range(4,93,8)): y=2+curva(x); on=(i+k//2)%3; o.r(x,y,1,1,'4').r(x-1,y+1,3,3,'sav'[i%3]if on else 'x').p(x,y+1,'e')
    return o.im
@adorno('banderines', 'Banderines', 'colgado')
def _(k):
    o = L(93, 16)
    for x in range(93): o.p(x,1+curva(x),'x')
    for i,x in enumerate(range(2,90,9)):
        y=2+curva(x+3); c='RxIaP'[i%5]
        for j in range(7): o.r(x+(j+1)//2,y+j,7-2*((j+1)//2),1,c)
    return o.im
@adorno('disco', 'Bola disco', 'colgado')
def _(k):
    o = L(15, 28).r(7,0,1,14,'5').disco(7,20,6.6,'j')
    for y in range(13,28):
        for x in range(15):
            if (x-7)**2+(y-20)**2<=43 and (x+y*2+k)%5==0: o.p(x,y,'e')
            elif (x-7)**2+(y-20)**2<=43 and (x*2+y+k)%4==0: o.p(x,y,'D' if (x+y)%3 else 'I')
    return o.im
@adorno('faroles', 'Faroles de papel', 'colgado')
def _(k):
    o = L(93, 20)
    for x in range(93): o.p(x,1+curva(x),'4')
    for i,x in enumerate((8,24,38,55,70,84)):
        y=2+curva(x); o.r(x-1,y,3,1,'K').r(x-3,y+1,7,6,'R').r(x-2,y+1,2,6,'s').r(x-3,y+3,7,1,'S').r(x-1,y+7,3,1,'K').r(x,y+8,1,2,'a')
    return o.im
# ---------- Ambiente ----------
def gotas(k, n, sem, f):
    r = random.Random(sem); o = L(93, 78)
    for _ in range(n): f(o, r, k)
    return o.im
@adorno('lluvia', 'Lluvia penquista', 'ambiente')
def _(k):
    def g(o,r,k): x,y=r.randrange(93),r.randrange(78); y=(y+k*78//8)%78; o.p(x,y,'Z').p(x,y+1,'j').p(x-1,y+2,'j')
    return gotas(k,60,3,g)
@adorno('luciernagas', 'Luciérnagas', 'ambiente')
def _(k):
    def g(o,r,k):
        x,y,f=r.randrange(4,89),r.randrange(8,66),r.randrange(8); t=(k+f)%8; x+=round(2*math.sin(t*math.pi/4))
        if t<5: o.p(x,y,'x').p(x+1,y,'a').p(x-1,y,'a').p(x,y-1,'a').p(x,y+1,'a')
        else: o.p(x,y,'A')
    return gotas(k,14,5,g)
@adorno('nieve', 'Nieve', 'ambiente')
def _(k):
    def g(o,r,k): x,y=r.randrange(93),r.randrange(78); y=(y+k*78//8)%78; q=r.random(); o.p(x+round(math.sin(y/6)),y,'e'); q<.35 and o.p(x+1+round(math.sin(y/6)),y,'e')
    return gotas(k,55,9,g)

# ---------- Hojas y muestra ----------
AQUI = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(AQUI, '../../frontend/img/mascota')
SUELO, FONDO = 13, 18                       # a cuántos puntos del borde de abajo se apoyan
LADO = {'campanil': 74, 'araucaria': 0, 'carpa': 49, 'iglesia': 52, 'caleuche': 51}  # el resto, al centro

def hoja(id):
    cuadros = [A[id][2](k) for k in range(8)]
    if all(c.tobytes() == cuadros[0].tobytes() for c in cuadros): cuadros = cuadros[:1]
    im = Image.new('RGBA', (cuadros[0].width, cuadros[0].height*len(cuadros)))
    for k, c in enumerate(cuadros): im.paste(c, (0, k*c.height))
    return im

def rincon(mascota, ids, k, P=4):
    ancho, alto = 93, 78; im = Image.new('RGBA', (ancho, alto), '#151E05')
    im.alpha_composite(Image.open(f'{IMG}/bosque.png').convert('RGBA').crop((113, 38, 206, 116)))
    def pega(d, x, y): im.alpha_composite(d.crop((0, max(0, -y), d.width, d.height)), (x, max(0, y)))
    de = lambda sitio: [(a, A[a][2](k)) for a in ids if A[a][1] == sitio]
    for a, d in de('fondo'): pega(d, LADO.get(a, (ancho-d.width)//2), 1 if a == 'caleuche' else alto-FONDO-d.height)
    for a, d in de('colgado'): pega(d, 72 if a == 'disco' else 0, 0)
    for i, (a, d) in enumerate(de('suelo')): pega(d, ancho-1-d.width if i else 1, alto-SUELO-d.height)
    im = im.resize((ancho*P, alto*P), Image.NEAREST)
    m = Image.open(f'{IMG}/{mascota}.png').convert('RGBA').crop((40*k, 0, 40*k+40, 34)).resize((320, 272), Image.NEAREST)
    im.alpha_composite(m.crop((0, 6, 320, 272)), (26, 0))
    for a, d in de('ambiente'): im.alpha_composite(d.resize(im.size, Image.NEAREST))
    return im.convert('RGB')

if __name__ == '__main__':
    if sys.argv[1] == 'muestra':
        fr = [rincon(sys.argv[3], sys.argv[4:], k) for k in range(8)]
        fr[0].save(f'{sys.argv[2]}/rincon.gif', save_all=True, append_images=fr[1:], duration=220, loop=0); fr[2].save(f'{sys.argv[2]}/rincon.png')
    else:
        os.makedirs(sys.argv[1], exist_ok=True)
        for id in A: hoja(id).save(f'{sys.argv[1]}/{id}.png', optimize=True)
