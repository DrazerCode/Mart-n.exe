"""Encuentra qué .js importa un archivo. Lo usan armar_afinador.py y iphone/armar_web.py."""
import posixpath
import re

IMPORTA = re.compile(r"""(?:^|;)\s*(?:import|export)\b[^;'"]*?["'](\.{1,2}/[^"']+)["']|\bimport\(\s*["'](\.{1,2}/[^"']+)["']""", re.M)


def importados(archivo, texto):
    """Los .js que importa un archivo, como rutas desde la carpeta de la página."""
    return [posixpath.normpath(posixpath.join(posixpath.dirname(archivo), a or b)) for a, b in IMPORTA.findall(texto)]
