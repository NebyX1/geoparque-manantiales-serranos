"""Export the Casa de la Cultura polyface surfaces from its DXF to a web GLB.

Convert the supplied DWG with ODA File Converter before running this script.
The drawing contains construction lines and circles as well as the 3D surfaces.
Only the polyface surfaces belong in the solid miniature.
"""

import argparse
import json
import struct
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

import ezdxf
import numpy as np
from ezdxf.disassemble import recursive_decompose


COLORS = {
    "Envolvente": "e1d6bc",
    "Planos superiores": "b5a58a",
    "Base y pavimento": "c3bba6",
    "Carpintería": "766b59",
    "Rejería": "525850",
}

# Street-side openings in the supplied drawing, in its original metres.
OPENINGS = (
    (8.40, 9.71, 0.0, 3.82),
    (28.77, 30.25, 2.07, 3.81),
    (32.12, 33.33, 0.13, 3.63),
    (34.42, 35.91, 2.07, 3.81),
)


def architectural_finish(points, block):
    if block == "Grupo#3":
        return "Rejería"
    if max(p.y for p in points) > 0.001 or min(p.y for p in points) >= -0.012:
        return None
    if block == "Grupo#1":
        return "Carpintería"
    if any(
        all(left <= p.x <= right and bottom <= p.z <= top for p in points)
        for left, right, bottom, top in OPENINGS
    ):
        return "Carpintería"
    return None


def load_faces(path):
    drawing = ezdxf.readfile(path)
    if drawing.units != 6:
        raise ValueError("Se esperaba un dibujo en metros")

    faces, finishes = [], []
    for root in drawing.modelspace():
        block = root.dxf.name if root.dxftype() == "INSERT" else None
        for entity in recursive_decompose((root,)):
            if entity.dxftype() != "POLYLINE" or not entity.is_poly_face_mesh:
                continue
            _, indexed_faces = entity.indexed_faces()
            for face in indexed_faces:
                if len(face) != 3:
                    raise ValueError("El modelo de origen debe contener caras trianguladas")
                points = list(face.points())
                finishes.append(architectural_finish(points, block))
                # Right-handed change of axes from DXF to glTF.
                faces.append([(x, z, -y) for x, y, z in points])

    vertices = np.asarray(faces, dtype=np.float64)
    if not faces or not np.isfinite(vertices).all():
        raise ValueError("El DXF no contiene superficies válidas")
    return vertices, finishes


def prepare_mesh(faces, finishes):
    lower = faces.min(axis=(0, 1))
    upper = faces.max(axis=(0, 1))
    center = (lower + upper) / 2
    center[1] = lower[1]
    faces = (faces - center).round(6)

    # The CAD has no materials. Use a restrained palette for the miniature.
    batches = defaultdict(list)
    seen = set()
    for face, finish in zip(faces, finishes, strict=True):
        normal = np.cross(face[1] - face[0], face[2] - face[0])
        length = np.linalg.norm(normal)
        key = tuple(sorted(map(tuple, face)))
        if length < 1e-10 or key in seen:
            continue
        seen.add(key)
        normal /= length
        if finish:
            material = finish
        elif np.max(face[:, 1]) <= 0.4531:
            material = "Base y pavimento"
        elif np.min(face[:, 1]) >= 3.6 and abs(normal[1]) > 0.55:
            material = "Planos superiores"
        else:
            material = "Envolvente"
        batches[material].append((face, normal.round(6)))
    return batches, upper - lower


def linear_color(hex_color):
    srgb = [int(hex_color[index : index + 2], 16) / 255 for index in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in srgb] + [1]


def export_glb(batches, target):
    data = bytearray()
    accessors, views, materials, primitives = [], [], [], []

    def accessor(values, component, layout, usage):
        while len(data) % 4:
            data.append(0)
        payload = values.tobytes(order="C")
        views.append(
            {"buffer": 0, "byteOffset": len(data), "byteLength": len(payload), "target": usage}
        )
        data.extend(payload)
        accessors.append(
            {
                "bufferView": len(views) - 1,
                "componentType": component,
                "count": len(values),
                "type": layout,
                "min": np.atleast_1d(values.min(axis=0)).tolist(),
                "max": np.atleast_1d(values.max(axis=0)).tolist(),
            }
        )
        return len(accessors) - 1

    for name in COLORS:
        if name not in batches:
            continue
        positions, normals, indices = [], [], []
        index = {}
        for face, normal in batches[name]:
            for position in face:
                key = (*position, *normal)
                if key not in index:
                    index[key] = len(positions)
                    positions.append(position)
                    normals.append(normal)
                indices.append(index[key])
        primitives.append(
            {
                "attributes": {
                    "POSITION": accessor(np.asarray(positions, dtype="<f4"), 5126, "VEC3", 34962),
                    "NORMAL": accessor(np.asarray(normals, dtype="<f4"), 5126, "VEC3", 34962),
                },
                "indices": accessor(np.asarray(indices, dtype="<u4"), 5125, "SCALAR", 34963),
                "material": len(materials),
            }
        )
        materials.append(
            {
                "name": name,
                "doubleSided": True,
                "pbrMetallicRoughness": {
                    "baseColorFactor": linear_color(COLORS[name]),
                    "roughnessFactor": 0.85,
                    "metallicFactor": 0,
                },
            }
        )

    gltf = {
        "asset": {"version": "2.0", "generator": "Geoparque Manantiales Serranos / CAD"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": "Casa de la Cultura de Minas", "mesh": 0}],
        "meshes": [{"primitives": primitives}],
        "materials": materials,
        "buffers": [{"byteLength": len(data)}],
        "bufferViews": views,
        "accessors": accessors,
    }
    encoded = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    encoded += b" " * (-len(encoded) % 4)
    data += b"\0" * (-len(data) % 4)
    header = struct.pack("<4sII", b"glTF", 2, 28 + len(encoded) + len(data))
    target.write_bytes(
        header + struct.pack("<I4s", len(encoded), b"JSON") + encoded
        + struct.pack("<I4s", len(data), b"BIN\0") + data
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dxf", type=Path)
    parser.add_argument("glb", type=Path)
    args = parser.parse_args()
    faces, finishes = load_faces(args.dxf)
    batches, dimensions = prepare_mesh(faces, finishes)
    triangles = sum(map(len, batches.values()))
    if triangles < 11 or triangles > 150000 or min(dimensions) <= 0:
        raise ValueError("Geometría vacía o fuera del presupuesto del visor")
    export_glb(batches, args.glb)
    buffer = args.glb.read_bytes()
    print(json.dumps({
        "sourceFaces": len(faces),
        "triangles": triangles,
        "materials": len(batches),
        "dimensionsMetres": dimensions.round(3).tolist(),
        "bytes": len(buffer),
        "sha256": sha256(buffer).hexdigest(),
    }))


if __name__ == "__main__":
    main()
