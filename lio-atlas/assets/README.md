# Bundled world map data and Earth imagery

## Thessaloniki overview · bundled fallback

**Contains modified Copernicus Sentinel data 2019**.
[Copernicus Sentinel data licence](https://ewds.climate.copernicus.eu/licences/ec-sentinel).
The [Sentinel-2 scene published by Copernicus and carried by LiFO](https://www.lifo.gr/now/greece/i-doryforiki-fotografia-tis-thessalonikis-poy-dimosieyse-i-eyropaiki-ypiresia-kopernikos)
was published on 13 October 2019. The acquisition date is unconfirmed.
The [source image](https://www.lifo.gr/sites/default/files/styles/max_1920x1920/public/articles/2020-08-18/thesaloniki_2.jpg?itok=3sU7clEX)
has no embedded geotransform. We estimated the extent from landmarks around the
port, White Tower, stadium and airport and reprojected it to geographic WGS84
for the existing ground renderer. The approximate extent [west, south, east, north]
is [22.5726751, 40.4904055, 23.2344543, 40.745748]. Displacements of several pixels
are possible. Use this roughly 29 m per pixel overview only for orientation.
The app applies the same mild display enhancement as for the other local crops.
The separate online orthophoto service supplies street detail.

`thessaloniki.webp` · 1920 × 968 · SHA-256
`d9fc8125ce2205233191445887d430e18d3047ac84e9ed2ac236f8835c29f351`

## Thessaloniki orthophotos · external service

The [Hellenic Cadastre layer](https://www.arcgis.com/home/item.html?id=53ddfbdef7fd43128e6d6c5fb40e59fb) is streamed on demand for non-commercial viewing. No tiles from this service are distributed with Lio Atlas. See the [viewing conditions](https://www.ktimatologio.gr/e-services/22) and [attribution terms](https://www.ktimatologio.gr/oroi-xrisis). The application draws its own markers and optional lighting above this layer.

Πηγή δεδομένων: Ν.Π.Δ.Δ. ΕΛΛΗΝΙΚΟ ΚΤΗΜΑΤΟΛΟΓΙΟ

## NASA Earth imagery — Lio Atlas 1.2

The satellite globe uses bundled historical imagery for the global view, then
transitions to EOX tiles for close-ups. The images are rendered on the same
MapLibre map as the existing geography and event layers. No NASA logo is included,
and the use of imagery does not imply NASA endorsement.

| Local asset | Format and dimensions | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| `nasa-blue-marble.webp` | WebP, 2048 × 1024 | 197,430 | `4a8b31164a6801813e97a829af47c9998b4d6f65defa693352d4f4fb39367fc6` |
| `nasa-black-marble-2016.jpg` | JPEG, 3600 × 1800 | 779,638 | `d87de751a264e4f8ff69c68de5dab9606daee87a6f15ae743c93200743bd7ec1` |

### Daytime texture: byte-preserved extraction from the supplied repository

`nasa-blue-marble.webp` is the exact decoded `EARTH_IMAGE` data URI from the
user's original `earth-3d.html` on `lio-atlas-regional-map`. The original Git blob
is `5a177de47b4a8791b688662f33400139c164cbf9`. The image was extracted without
re-encoding or other changes to its bytes.

- Verified immediate source: [the original repository file](https://github.com/lio1988/earth-globe/blob/1ac84b9d5657a5bc61e781ed64c2742b1802c737/earth-3d.html).
- Original provenance supplied by the user: [Blue Marble Next Generation + topography + bathymetry](https://commons.wikimedia.org/wiki/File:Blue_Marble_Next_Generation_%2B_topography_%2B_bathymetry.jpg).
- That source page credits **NASA Earth Observatory / Reto Stöckli**, with modifications by **NordNordWest**, and identifies the image date as **August 2004**.
- The linked source page marks the original as public domain. The local asset is a smaller WebP derivative already present in the user's repository; its bytes were verified against that repository asset, not against the original NASA or Wikimedia JPEG.

The extraction and local format/hash checks were performed on **2027-01-01**.

### Night texture: official NASA Black Marble 2016

`nasa-black-marble-2016.jpg` was downloaded unchanged from the official NASA asset
URL on **2027-01-01**:

```text
https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg
```

The source is [NASA Earth Observatory — Earth at Night / Black Marble: Flat Maps](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/).
It is a composite of observed night lights from 2016, not a live feed. Credit:
**NASA Earth Observatory**. The official download was kept byte for byte; the
dimensions and hash above identify the precise bundled file.

### Rendering transformations and limits

The satellite view uses an independent Canvas 2D layer aligned to the
MapLibre camera. It samples the equirectangular photographs on a sphere or
in a flat map. It also includes four WebP close-ups extracted from the original
earth-3d.html, for Greece, Crete, Attica and central Athens. Attribution for
these images and online tiles follows.

EOxCloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel
data 2016 & 2017) · https://cloudless.eox.at/ · https://maps.eox.at/
Licensed under CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/
The images are cropped and resampled onto the map, with local midtone and detail enhancement, blended edges and
optional computational shading. They show archived observations.

The global texture fades into EOX imagery from zoom 2.8 to 4.2. Night lights from
Black Marble belong to the global view. The EOX close-ups use calculated night
shading over daytime imagery. The current-time mode uses an approximate UTC
solar calculation; it does not make either historical image a current observation.

## Recent imagery requested at runtime

For Athens and Thessaloniki the optional city layer queries the public
[Sentinel-2 L2A collection](https://planetarycomputer.microsoft.com/api/stac/v1/collections/sentinel-2-l2a)
through Microsoft Planetary Computer. The provider renders the visual bands.
The map applies a small contrast and brightness adjustment, resampling, and
optional lighting. The layer credits modified Copernicus Sentinel data using
the acquisition year. No downloaded scene, access key or signed URL is bundled.
EOX remains below this layer in case of gaps.

## Thessaloniki city data — Lio Atlas 1.6

| File | Contents | Source and licence | Made by |
| --- | --- | --- | --- |
| `roads/thessaloniki.json` | 3,802 road centre lines with name, class and direction | © OpenStreetMap contributors, ODbL 1.0 | `scripts/build-roads.mjs` |
| `places/thessaloniki.json` | 172 points of interest with Greek and English names | © OpenStreetMap contributors, ODbL 1.0; order, article titles and missing English names from Wikidata, CC0 | `scripts/build-places.mjs` |
| `cameras/thessaloniki.json` | 14 public cameras: position, view, operator and embed id | Compiled by hand from the operators' public pages; no pictures are stored | checked by `scripts/check-cameras.mjs` |

The traffic provider identifies each road by the OpenStreetMap way id of its own,
older network. The road lines therefore come from OpenStreetMap as it was in
**early 2018**; the file records the main date, 2018-02-15. Newer streets and small
residential streets are missing. The places carry the date of their data as well and
are not a live source.

Both OpenStreetMap files are derivative databases and stay under the
[ODbL](https://www.openstreetmap.org/copyright): keep the credit and the licence when
you publish them again. The cameras belong to their operators. Only the embed of each
host may be shown, never a stored copy or a screenshot of the picture.

## Natural Earth vector geography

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
