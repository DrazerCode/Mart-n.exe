"""Convierte las maquetas del lienzo de diseño (.dc.html) en páginas HTML
normales que se abren con doble clic en cualquier navegador.

Uso (desde la raíz del repo):
    python herramientas/exportar_maquetas.py

Lee  maquetas/musica/fuente/*.dc.html
Crea maquetas/musica/html/claro/*.html y maquetas/musica/html/oscuro/*.html

Cómo funciona: cada maqueta tiene huecos como {{t.acc}} que se rellenan con
los colores del tema (claro u oscuro) definidos en temas.json. El script
sustituye esos huecos por el color real y quita la parte del editor.
"""
import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent / "maquetas" / "musica"
TEMAS = json.loads((RAIZ / "temas.json").read_text(encoding="utf-8"))


def exportar(origen: Path, modo: str) -> str:
    html = origen.read_text(encoding="utf-8")
    tema = TEMAS[modo]
    # 1. Rellenar los huecos {{t.nombre}} con el color del tema.
    html = re.sub(r"\{\{\s*t\.(\w+)\s*\}\}", lambda m: tema[m.group(1)], html)
    # 2. Quitar lo que solo usa el editor del lienzo.
    html = html.replace('<script src="./support.js"></script>\n', "")
    html = re.sub(r'<script type="text/x-dc".*?</script>\s*', "", html, flags=re.S)
    # 3. <helmet> (fuentes y estilos) pasa al <head>; <x-dc> desaparece.
    helmet = re.search(r"<helmet>(.*?)</helmet>", html, flags=re.S)
    if helmet:
        html = html.replace(helmet.group(0), "")
        html = html.replace("</head>", helmet.group(1).strip() + "\n</head>", 1)
    html = html.replace("<x-dc>\n", "").replace("</x-dc>\n", "")
    return html


def main() -> None:
    for modo in TEMAS:
        destino = RAIZ / "html" / modo
        destino.mkdir(parents=True, exist_ok=True)
        for origen in sorted((RAIZ / "fuente").glob("*.dc.html")):
            nombre = origen.name.replace(".dc.html", ".html").replace("Main.html", "Paleta.html")
            (destino / nombre).write_text(exportar(origen, modo), encoding="utf-8")
            print(f"{modo}/{nombre}")


if __name__ == "__main__":
    main()
