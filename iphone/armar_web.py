"""Junta la página de la app de iPhone: iphone/web/ más lo que reutiliza de frontend/.

Uso:  python3 iphone/armar_web.py [carpeta]     (de fábrica: salida/iphone-web)
Para verla en el PC: python3 -m http.server -d salida/iphone-web  →  http://localhost:8000
(ahí se ve la pantalla, pero el micrófono, el QR y la música necesitan el iPhone).
"""
import pathlib
import shutil
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
REUTILIZA = ["css/fuentes.css", "css/paleta.css", "img/logo-blanco.svg", "js/ensayo/deteccion.js", "js/ensayo/afinaciones.js"]

destino = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "salida" / "iphone-web"
shutil.copytree(RAIZ / "iphone" / "web", destino, dirs_exist_ok=True)
shutil.copytree(RAIZ / "frontend" / "fuentes", destino / "fuentes", dirs_exist_ok=True)
for archivo in REUTILIZA:
    (destino / archivo).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(RAIZ / "frontend" / archivo, destino / archivo)
print(f"Página en {destino}")
