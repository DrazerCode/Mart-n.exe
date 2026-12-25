"""Arma la página propia del Afinador (web/afinador/) con los archivos de frontend/.

Uso:  python3 herramientas/armar_afinador.py [carpeta]     (de fábrica: salida/web)
Para verla: python3 -m http.server -d salida/web  →  http://localhost:8000/afinador/

Copia solo lo que la página usa: nada más del repositorio queda publicado. Los .js se encuentran
solos, siguiendo los «import» desde pagina.js: si uno falta, aquí se detiene con un error, en vez
de publicar una página en negro (pasó en la 0.10.3).
"""
import pathlib
import posixpath
import re
import shutil
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
# Lo que pide index.html; los .js no van aquí (ver importados).
ARCHIVOS = [
    "remoto/remoto.css", "remoto/icono.png",
    "css/fuentes.css", "css/paleta.css", "css/medidor.css", "img/logo-blanco.svg",
]

IMPORTA = re.compile(r"""(?:^|;)\s*(?:import|export)\b[^;'"]*?["'](\.{1,2}/[^"']+)["']|\bimport\(\s*["'](\.{1,2}/[^"']+)["']""", re.M)


def importados(archivo, texto):
    """Los .js que importa un archivo, como rutas desde la carpeta de la página."""
    return [posixpath.normpath(posixpath.join(posixpath.dirname(archivo), a or b)) for a, b in IMPORTA.findall(texto)]


def todos_los_js():
    por_ver = importados("pagina.js", (RAIZ / "web" / "afinador" / "pagina.js").read_text(encoding="utf-8"))
    vistos = []
    while por_ver:
        archivo = por_ver.pop()
        if archivo not in vistos:
            vistos.append(archivo)
            por_ver += importados(archivo, (RAIZ / "frontend" / archivo).read_text(encoding="utf-8"))
    return sorted(vistos)


destino = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else RAIZ / "salida" / "web") / "afinador"
shutil.copytree(RAIZ / "web" / "afinador", destino, dirs_exist_ok=True)
shutil.copytree(RAIZ / "frontend" / "fuentes", destino / "fuentes", dirs_exist_ok=True)
for archivo in ARCHIVOS + todos_los_js():
    (destino / archivo).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(RAIZ / "frontend" / archivo, destino / archivo)
print(f"Página del Afinador en {destino}")
