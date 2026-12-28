#!/bin/bash
# Compila la app de iPhone en un Mac con Xcode (lo corre GitHub: .github/workflows/iphone.yml).
# Sin proyecto de Xcode: swiftc compila los .swift y aquí se arma la carpeta .app y el .ipa.
# El .ipa sale sin firma de Apple: la pone SideStore o BloomBox al instalarla.
set -euo pipefail
cd "$(dirname "$0")/.."
SALIDA=salida/iphone
APP="$SALIDA/Payload/Martin.app"
rm -rf "$SALIDA"
mkdir -p "$APP"

# Primero las pruebas, que corren en el mismo Mac.
xcrun -sdk macosx swiftc -swift-version 5 -parse-as-library iphone/app/Cola.swift iphone/app/Cruce.swift iphone/pruebas/pruebas.swift -o "$SALIDA/pruebas"
"$SALIDA/pruebas"

xcrun -sdk iphoneos swiftc -target arm64-apple-ios16.0 -swift-version 5 -O -parse-as-library \
  -module-name Martin iphone/app/*.swift -o "$APP/Martin"
cp iphone/Info.plist "$APP/Info.plist"

# Íconos en los tamaños que pide iOS, desde el del Remoto.
sips -z 120 120 frontend/remoto/icono-512.png --out "$APP/Icono60x60@2x.png" >/dev/null
sips -z 180 180 frontend/remoto/icono-512.png --out "$APP/Icono60x60@3x.png" >/dev/null
sips -z 152 152 frontend/remoto/icono-512.png --out "$APP/Icono76x76@2x~ipad.png" >/dev/null

python3 iphone/armar_web.py "$APP/web"
codesign --force --sign - "$APP"
(cd "$SALIDA" && zip -qry Martin.ipa Payload)
ls -lh "$SALIDA/Martin.ipa"
