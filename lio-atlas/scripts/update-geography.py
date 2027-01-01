#!/usr/bin/env python3
"""Rebuild the regional globe geometry from verified Natural Earth sources.

Usage:
  python3 scripts/update-geography.py
  python3 scripts/update-geography.py --source-dir /path/to/downloaded/sources

Natural Earth 50m/10m denote map scales of 1:50 million and 1:10 million,
not metre-level positional accuracy. Original coordinate values are preserved.
Only the regional geometry asset is written; this script does not change the
overview, labels, application code, or hosting configuration.
"""

import argparse
import hashlib
import json
import math
from pathlib import Path
import urllib.request


ROOT = Path(__file__).resolve().parents[1]
SOURCE_ROOT = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson"
SOURCE_HASHES = {
    "50m": "3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb",
    "10m": "239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255",
}
DETAIL_COUNTRIES = {
    "GRC", "ALB", "MKD", "BGR", "TUR", "CYP", "ITA",
    "ROU", "MNE", "SRB", "BIH", "HRV", "SVN", "HUN",
}
ISLAND_CHECKS = {
    "Crete": [24.9, 35.2],
    "Rhodes": [27.98, 36.19],
    "Corfu": [19.82, 39.62],
    "Lesbos": [26.272, 39.247],
    "Chios": [26.08, 38.36],
    "Naxos": [25.49, 37.06],
    "Euboea": [23.85, 38.57],
    "Thassos": [24.65, 40.68],
    "Lefkada": [20.65, 38.72],
    "Zakynthos": [20.78, 37.75],
    "Kefalonia": [20.57, 38.2],
    "Samos": [26.83, 37.75],
    "Kos": [27.15, 36.84],
}


def load_source(scale, source_dir=None):
    filename = f"ne_{scale}_admin_0_countries.geojson"
    if source_dir is not None:
        data = (source_dir / filename).read_bytes()
    else:
        with urllib.request.urlopen(f"{SOURCE_ROOT}/{filename}", timeout=30) as response:
            data = response.read(32 * 1024 * 1024 + 1)
    if len(data) > 32 * 1024 * 1024:
        raise ValueError(f"Unexpected source size: {scale}")
    digest = hashlib.sha256(data).hexdigest()
    if digest != SOURCE_HASHES[scale]:
        raise ValueError(
            f"Natural Earth {scale} differs from the verified 2027-01-01 source. "
            "Review the updated dataset and provenance before changing its expected hash."
        )
    document = json.loads(data)
    if document.get("type") != "FeatureCollection":
        raise ValueError("Expected a GeoJSON FeatureCollection")
    return document["features"]


def usable_code(properties):
    for key in ("ISO_A3_EH", "ISO_A3", "ADM0_A3"):
        value = properties.get(key)
        if isinstance(value, str) and value and value != "-99":
            return value
    raise ValueError("Country without a usable identification code")


def build_regional(overview, detailed):
    by_admin = {feature["properties"]["ADM0_A3"]: feature for feature in detailed}
    missing = DETAIL_COUNTRIES - set(by_admin)
    if missing:
        raise ValueError(f"Missing detailed country records: {sorted(missing)}")
    result = []
    replaced = []
    for index, base in enumerate(overview):
        admin = base["properties"]["ADM0_A3"]
        high_detail = admin in DETAIL_COUNTRIES
        source = by_admin[admin] if high_detail else base
        if source["geometry"]["type"] not in ("Polygon", "MultiPolygon"):
            raise ValueError(f"Unexpected geometry for {admin}")
        properties = source["properties"]
        name = properties.get("NAME_EN") or properties.get("NAME") or properties["ADMIN"]
        result.append({
            "type": "Feature",
            "id": index,
            "properties": {
                "name": name,
                "name_el": properties.get("NAME_EL") or name,
                "iso": usable_code(properties),
                "sourceScale": "1:10,000,000" if high_detail else "1:50,000,000",
                "labelLng": properties["LABEL_X"],
                "labelLat": properties["LABEL_Y"],
            },
            "geometry": source["geometry"],
        })
        if high_detail:
            replaced.append(admin)
    if set(replaced) != DETAIL_COUNTRIES:
        raise ValueError("The regional base does not contain every selected detailed country")
    return {"type": "FeatureCollection", "features": result}


def polygons(geometry):
    return geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]


def ring_contains(ring, point):
    """Ray crossing for interior spot checks, including explicit hole handling below."""
    x, y = point
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > y) != (y2 > y) and x < x1 + (x2 - x1) * (y - y1) / (y2 - y1):
            inside = not inside
    return inside


def contains(geometry, point):
    return any(
        ring_contains(polygon[0], point)
        and not any(ring_contains(hole, point) for hole in polygon[1:])
        for polygon in polygons(geometry)
    )


def validate_regional(document):
    features = document["features"]
    if len({feature["id"] for feature in features}) != len(features):
        raise ValueError("Duplicate country feature IDs")
    for feature in features:
        for polygon in polygons(feature["geometry"]):
            for ring in polygon:
                if len(ring) < 4 or ring[0] != ring[-1]:
                    raise ValueError("Invalid or unclosed polygon ring")
                for longitude, latitude in ring:
                    if not (math.isfinite(longitude) and math.isfinite(latitude)
                            and -180 <= longitude <= 180 and -90 <= latitude <= 90):
                        raise ValueError("Invalid geographic coordinate")
    greece = next(feature["geometry"] for feature in features if feature["properties"]["iso"] == "GRC")
    missing = [name for name, point in ISLAND_CHECKS.items() if not contains(greece, point)]
    if missing:
        raise ValueError(f"Greek island spot checks failed: {missing}")
    return {
        "greek_polygon_components": len(polygons(greece)),
        "greek_coordinate_pairs": sum(len(ring) for polygon in polygons(greece) for ring in polygon),
        "island_spot_checks": len(ISLAND_CHECKS),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, help="Use these already downloaded, hash-verified GeoJSON files")
    parser.add_argument("--output", type=Path, default=ROOT / "assets" / "countries-regional.geojson")
    args = parser.parse_args()
    regional = build_regional(load_source("50m", args.source_dir), load_source("10m", args.source_dir))
    validation = validate_regional(regional)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(regional, ensure_ascii=False, separators=(",", ":")) + "\n"
    args.output.write_text(serialized, encoding="utf-8")
    print(json.dumps({
        "file": str(args.output),
        "features": len(regional["features"]),
        "high_detail_countries": len(DETAIL_COUNTRIES),
        "bytes": args.output.stat().st_size,
        "sha256": hashlib.sha256(args.output.read_bytes()).hexdigest(),
        "validation": validation,
    }, indent=2))


if __name__ == "__main__":
    main()
