# Bundled world map data

## Provenance

- Dataset: Natural Earth Admin 0 — Countries, 1:110 million scale.
- Publisher/maintainer: Natural Earth / Nathaniel Vaughn Kelso and contributors.
- Retrieved: **2027-01-01**.
- Exact source URL: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
- Resolved download URL: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
- Upstream source page: https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson
- Download SHA-256: `6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f`.
- Natural Earth terms: https://www.naturalearthdata.com/about/terms-of-use/

## Licence

Natural Earth's primary terms of use put its raster and vector map data in the
public domain and allow modification and redistribution for personal, educational
and commercial uses. Credit is optional; Lio Atlas credits Natural Earth. This
notice concerns the map data, not a licence for unrelated site code or branding.

## Transformations

`countries.geojson` contains 177 source features. Polygon and MultiPolygon
geometries and numeric coordinate values are preserved without simplification.
Original properties were reduced to `name`, `name_el`, `iso`, `labelLng`, and `labelLat`.
Names use `NAME_EN`, falling back to `NAME` or `ADMIN`. Greek `name_el` uses
`NAME_EL`/`name_el` where present, falling back to the same English name. `iso` uses `ISO_A3_EH`,
then `ISO_A3`, then `ADM0_A3`; Natural Earth administrative codes may appear for
features without an ISO code. Sequential numeric feature IDs were assigned.

`country-labels.geojson` contains 177 Point features using the upstream
`LABEL_X` and `LABEL_Y` coordinates. No centroids were invented. Missing/invalid
label positions omitted: none.

Coordinates use WGS84 decimal degrees in GeoJSON longitude, latitude order.
This small-scale dataset is for overview maps; it is not street-level geography.
Boundaries and labels reproduce the source and do not indicate endorsement of
territorial claims.

## Regional geography

`countries-regional.geojson` is the more detailed regional layer. Its entity list
comes from the Natural Earth **1:50 million** Admin 0 countries collection. For
14 countries around Greece and the Balkans, the geometry and retained properties
come from the corresponding **1:10 million** feature, matched by `ADM0_A3`:

Greece (`GRC`), Albania (`ALB`), North Macedonia (`MKD`), Bulgaria (`BGR`),
Turkey (`TUR`), Cyprus (`CYP`), Italy (`ITA`), Romania (`ROU`), Montenegro (`MNE`),
Serbia (`SRB`), Bosnia and Herzegovina (`BIH`), Croatia (`HRV`), Slovenia (`SVN`),
and Hungary (`HUN`). Additional entities present only in the 1:10 million source
are not added to the 1:50 million entity list.

The upstream filenames use `50m` and `10m` to mean these map scales, **not 50 metre
or 10 metre positional accuracy**. These data provide a clearer regional outline;
they do not provide streets or a complete inventory of every small island.

### Regional source provenance

Both files were retrieved on **2027-01-01** from the same Natural Earth repository
as the overview data. They are covered by the public-domain terms linked above.

| Source | Exact download URL | Download SHA-256 |
| --- | --- | --- |
| 1:50 million, 242 features | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson | `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb` |
| 1:10 million, 258 features | https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson | `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255` |

### Regional transformations and validation

Polygon rings and coordinate values are retained exactly from each selected
source feature, without simplification or rounding. Properties are reduced to
`name`, `name_el`, `iso`, `sourceScale`, `labelLng`, and `labelLat`. Name and code
fallbacks follow the overview rules above; label positions use the selected
source's official `LABEL_X` and `LABEL_Y`. `sourceScale` records
`1:10,000,000` or `1:50,000,000`. Numeric feature IDs run from 0 to 241.

The resulting file contains **242 features**, including **14 at the higher
detail level**. It is **2,690,835 bytes** uncompressed and **989,120 bytes** under
Python's standard gzip compression. Its SHA-256 is
`da35a8addbe5b6bb8d6415c299c8a230414a93bbf577ad9e844b53aeab4e9ad5`.

| Greece geometry | Polygon components | Coordinate pairs, including ring closure |
| --- | ---: | ---: |
| Existing 1:110 million overview | 2 | 54 |
| Original 1:50 million source | 40 | 923 |
| New 1:10 million regional feature | 74 | 6,096 |

Polygon components include the mainland as well as represented islands; they
should not be interpreted as a complete island count. Interior point checks pass
for Crete, Rhodes, Corfu, Lesbos, Chios, Naxos, Euboea, Thassos, Lefkada,
Zakynthos, Kefalonia, Samos, and Kos. Of these 13 points, the old 1:110 million
geometry contains only the Crete point. The rebuild also validates unique feature
IDs, closed polygon rings, and finite coordinates within geographic bounds.

### Rebuilding

Run from the project root:

```sh
python3 scripts/update-geography.py
```

To use previously downloaded source files, place both GeoJSON files named in
the source table in a directory and run:

```sh
python3 scripts/update-geography.py --source-dir /path/to/natural-earth-sources
```

The script requires the recorded source hashes to match before producing output.
If the upstream `master` branch changes, review the new source and update the
provenance and hashes explicitly. It writes only the regional asset; the existing
overview and country-label files remain separate. The script prints the output
hash and validation results after a successful rebuild.
