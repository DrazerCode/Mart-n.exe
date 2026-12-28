"""La app de iPhone en el navegador del PC, con una colección inventada y sin Swift.

Uso:  python3 iphone/pruebas/simulador.py   →  http://localhost:8123      (?pc=no: sin conexión · ?vacia: recién instalada)
Responde lo mismo que Servidor.swift; simulador.js hace de Puente.swift. Nada suena de verdad.
"""
import http.server
import json
import pathlib
import sys
import tempfile
import urllib.parse

AQUI = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent))
import armar_web  # noqa: E402

GENEROS = ["Rock", "Punk", "Pop", "Folk"]
COLORES = ["#C8512B", "#2F5D7C", "#26493C", "#7A6A8C", "#A92F2F", "#3C86B4", "#8E2B3A", "#E2B33C", "#4C5E2B", "#1F1B18"]
DISCOS = [{"id": d, "titulo": f"Disco {d}" if d % 4 else f"Un disco con un nombre bien largo {d}", "artista": f"Artista {d % 7 + 1}", "artistaOrden": f"Artista {d % 7 + 1}",
           "anio": 1980 + d, "genero": GENEROS[d % 4], "portada": f"{d:08x}" if d != 5 else "", "color": COLORES[d % 10], "canciones": 9, "escuchas": d * 7 % 40,
           "agregado": 1700000000 + d * 86400, "calificacion": 0, "duracionMs": 9 * 190000} for d in range(1, 31)]
CANCIONES = [{"id": d["id"] * 100 + p, "titulo": f"Canción {p} del disco {d['id']}", "artista": d["artista"], "pista": p, "numDisco": 1, "duracionMs": 150000 + p * 9000,
              "escuchas": (d["id"] * p) % 23, "calificacion": 0, "tieneLetra": True, "tieneAcordes": p == 1, "discoId": d["id"], "disco": d["titulo"], "portada": d["portada"],
              "color": d["color"], "genero": d["genero"], "favorita": p == 2, "flac": False} for d in DISCOS for p in range(1, 10)]
# Lo que solo está en el iPad: ids negativos, como los de Biblioteca.swift.
DISCOS.append({**DISCOS[5], "id": -1, "titulo": "Pasado con iTunes", "artista": "Banda del iPad", "artistaOrden": "Banda del iPad", "agregado": 1800000000})
CANCIONES += [{**CANCIONES[45], "id": -p, "titulo": f"Solo en el iPad {p}", "artista": "Banda del iPad", "pista": p, "discoId": -1, "disco": "Pasado con iTunes", "favorita": False} for p in range(1, 10)]
FAVORITAS = [c for c in CANCIONES if c["favorita"]]


def lista(i, nombre, tipo, cs):
    return {"id": i, "nombre": nombre, "tipo": tipo, "canciones": len(cs), "duracionMs": sum(c["duracionMs"] for c in cs), "portadas": [c["portada"] for c in cs[:4]]}


LISTAS = {1: ("Favoritas", "favoritas", FAVORITAS), 2: ("Pendientes", "pendientes", []), 3: ("Ensayo jueves", "manual", CANCIONES[10:30])}
LETRA = "\n".join(f"[00:{s:02d}.00]Línea inventada número {s // 4 + 1}" for s in range(0, 60, 4))


def responder(ruta):
    partes = ruta.split("/")
    if ruta == "discos":
        return DISCOS
    if partes[0] == "disco":
        return [c for c in CANCIONES if c["discoId"] == int(partes[1])]
    if partes[0] != "leer":
        return None
    return {
        "canciones": lambda: CANCIONES,
        "listas": lambda: [lista(i, *l) for i, l in LISTAS.items()],
        "lista": lambda: LISTAS[int(partes[2])][2],
        "listasDe": lambda: [],
        "letra": lambda: LETRA,
        "mezclas": lambda: [{"clave": "m", "titulo": "Mezcla de Rock", "canciones": CANCIONES[:20], "portadas": [d["portada"] for d in DISCOS[:4]], "duracionMs": 3600000}],
        "descubrir": lambda: {},
        "nueva": lambda: {},
    }[partes[1]]()


class Pagina(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        ruta = urllib.parse.urlparse(self.path).path.strip("/").removeprefix("medios/")
        if ruta.startswith("portada/"):
            n = int(ruta.split("/")[1], 16)
            return self.mandar("image/svg+xml", f"""<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 100 100"><rect width="100" height="100" fill="{COLORES[n % 10]}"/>
                <circle cx="{20 + n * 13 % 60}" cy="{25 + n * 7 % 50}" r="{14 + n % 14}" fill="{COLORES[(n + 7) % 10]}"/><path d="M0 {60 + n % 25}L100 {80 - n % 30}V100H0z" fill="{COLORES[(n + 3) % 10]}"/></svg>""")
        if ruta in ("", "index.html"):
            html = pathlib.Path(self.directory, "index.html").read_text(encoding="utf-8")
            return self.mandar("text/html; charset=utf-8", html.replace("<script", f"<script>{(AQUI / 'simulador.js').read_text(encoding='utf-8')}</script><script", 1))
        datos = responder(ruta)
        return super().do_GET() if datos is None else self.mandar("application/json", json.dumps(datos))

    def mandar(self, tipo, texto):
        cuerpo = texto.encode()
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def log_message(self, *_):
        pass


carpeta = tempfile.mkdtemp()
armar_web.armar(pathlib.Path(carpeta))
print("La app está en http://localhost:8123  (Ctrl+C para cerrar)")
http.server.ThreadingHTTPServer(("127.0.0.1", 8123), lambda *a: Pagina(*a, directory=carpeta)).serve_forever()
