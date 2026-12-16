#!/usr/bin/env python3
"""Copia la versión de internal/app/version.go a build/windows/winres.json
(propiedades del .exe) y la imprime como «NUM NOMBRE» para los flujos de GitHub.

Así la versión se escribe en un solo lugar: internal/app/version.go.
Uso:  python3 herramientas/poner_version.py
"""
import json
import pathlib
import re
import sys

raiz = pathlib.Path(__file__).resolve().parent.parent
go = (raiz / "internal/app/version.go").read_text(encoding="utf-8")
num = re.search(r'^\s*versionNum\s*=\s*"([^"]+)"', go, re.M)
nombre = re.search(r'^\s*version\s*=\s*"([^"]+)"', go, re.M)
if not num or not nombre:
    sys.exit("No encuentro versionNum / version en internal/app/version.go")
num, nombre = num.group(1), nombre.group(1)
if not re.fullmatch(r"\d+(\.\d+)*", num):
    sys.exit(f"versionNum debe ser solo números con puntos: {num!r}")
cuatro = ".".join((num.split(".") + ["0"] * 4)[:4])

p = raiz / "build/windows/winres.json"
d = json.loads(p.read_text(encoding="utf-8"))
d["RT_MANIFEST"]["#1"]["0409"]["identity"]["version"] = cuatro
v = d["RT_VERSION"]["#1"]["0000"]
v["fixed"]["file_version"] = v["fixed"]["product_version"] = cuatro
for idioma in v["info"].values():
    idioma["FileVersion"] = cuatro
    idioma["ProductVersion"] = f"{num} · {nombre}"
p.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(num, nombre)
