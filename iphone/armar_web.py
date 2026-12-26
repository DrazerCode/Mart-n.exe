"""Junta la página de la app de iPhone: iphone/web/ más lo que reutiliza de frontend/.

Uso:  python3 iphone/armar_web.py [carpeta]     (de fábrica: salida/iphone-web)
Para verla en el PC: python3 iphone/pruebas/simulador.py  (trae una colección inventada).

Los .js se encuentran solos, siguiendo los «import» desde app.js (igual que herramientas/armar_afinador.py).
Si un archivo está en iphone/web/ y en frontend/ con el mismo nombre, manda el de iphone/web/: así la app
cambia el micrófono (js/ensayo/microfono.js) sin tocar el Afinador.
"""
import pathlib
import shutil
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "herramientas"))
from importados import importados  # noqa: E402

PROPIA, COMUN = RAIZ / "iphone" / "web", RAIZ / "frontend"
ESTILOS = ["css/fuentes.css", "css/paleta.css", "css/medidor.css", "remoto/remoto.css", "img/logo-blanco.svg"]


def donde(archivo):
    return next(c / archivo for c in (PROPIA, COMUN) if (c / archivo).exists() or c is COMUN)


def armar(destino):
    shutil.copytree(PROPIA, destino, dirs_exist_ok=True)
    shutil.copytree(COMUN / "fuentes", destino / "fuentes", dirs_exist_ok=True)
    por_ver, vistos = ["app.js"], set()
    while por_ver:
        archivo = por_ver.pop()
        if archivo not in vistos:
            vistos.add(archivo)
            por_ver += importados(archivo, donde(archivo).read_text(encoding="utf-8"))
    for archivo in ESTILOS + sorted(vistos):
        (destino / archivo).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(donde(archivo), destino / archivo)


if __name__ == "__main__":
    carpeta = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "salida" / "iphone-web"
    armar(carpeta)
    print(f"Página en {carpeta}")
