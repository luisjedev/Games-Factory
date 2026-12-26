"""Redondea los decimales de un GLB que nadie ve: la descarga comprimida baja a la mitad.
Lo llama model.py al exportar. A mano: python3 scripts/recorte.py games/<juego>/src/assets/*.glb"""
import json
import struct
import sys
from array import array
from pathlib import Path

# posición: 0,12 mm con el metro como unidad
PASO = {"POSITION": 2**-13, "NORMAL": 2**-7, "TEXCOORD_0": 2**-11, "COLOR_0": 2**-10, "WEIGHTS_0": 2**-8}
ANCHO = {"VEC2": 2, "VEC3": 3, "VEC4": 4}


def recorta(ruta):
    datos = bytearray(Path(ruta).read_bytes())
    n = struct.unpack_from("<I", datos, 12)[0]
    gltf = json.loads(datos[20:20 + n])
    paso_uv = 2**-14 if gltf.get("images") else PASO["TEXCOORD_0"]  # con textura, el UV es una posición en ella
    for i, paso in {(i, paso_uv if k == "TEXCOORD_0" else PASO[k]) for m in gltf["meshes"] for p in m["primitives"] for k, i in p["attributes"].items() if k in PASO}:
        a = gltf["accessors"][i]
        v = gltf["bufferViews"][a["bufferView"]]
        if a["componentType"] != 5126 or "byteStride" in v:
            continue
        inicio = 28 + n + v.get("byteOffset", 0) + a.get("byteOffset", 0)
        fin = inicio + a["count"] * ANCHO[a["type"]] * 4
        datos[inicio:fin] = array("f", [round(x / paso) * paso for x in array("f", datos[inicio:fin])]).tobytes()
    Path(ruta).write_bytes(datos)


if __name__ == "__main__":
    for ruta in sys.argv[1:]:
        recorta(ruta)
