"""Arma la página propia del Afinador (web/afinador/) con los archivos de frontend/.

Uso:  python3 herramientas/armar_afinador.py [carpeta]     (de fábrica: salida/web)
Para verla: python3 -m http.server -d salida/web  →  http://localhost:8000/afinador/

Copia solo lo que la página usa: nada más del repositorio queda publicado.
"""
import pathlib
import shutil
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
ARCHIVOS = [
    "remoto/afinador.js", "remoto/comun.js", "remoto/remoto.css", "remoto/icono.png",
    "js/iconos.js", "js/formato.js",
    "js/ensayo/afinaciones.js", "js/ensayo/cuerda.js", "js/ensayo/deteccion.js",
    "js/ensayo/medidor.js", "js/ensayo/microfono.js",
    "css/fuentes.css", "css/paleta.css", "css/medidor.css", "img/logo-blanco.svg",
]

destino = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else RAIZ / "salida" / "web") / "afinador"
shutil.copytree(RAIZ / "web" / "afinador", destino, dirs_exist_ok=True)
shutil.copytree(RAIZ / "frontend" / "fuentes", destino / "fuentes", dirs_exist_ok=True)
for archivo in ARCHIVOS:
    (destino / archivo).parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(RAIZ / "frontend" / archivo, destino / archivo)
print(f"Página del Afinador en {destino}")
