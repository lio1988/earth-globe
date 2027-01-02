"""Nikis facades, single-frame geometric review, 2048 x 1536.

Run python measure03.py after record.py. Requires Python, NumPy and Pillow.
Optional --kit points to the local-kit folder. --baseline-only skips version 03.

Uses projected *mesh* edges, not rendered pixel segmentation. Heights, roll,
occlusion and the ground datum are not independently validated. The same photo
informed the design. These residuals do not establish true dimensions. The
additional edge check is at 8 pixels below each respective crown (a relative
cross section, not necessarily the same absolute image row). Width is in x.
The roof lines are manually interpreted, particularly behind parapets.
Source geometry includes © OpenStreetMap contributors, ODbL 1.0.
"""
from pathlib import Path
import argparse
import hashlib
import json
import numpy as np
from PIL import Image

# Camera from framing.js, fitted to 24 lawn controls. Never refit on the buildings.
CAM = (-92.10684578, -126.30311216, 57.238, 36.53676, -7.99339, 64.869637)
PHOTO_HASH = "5b7f79a2f193ac5eb3d7a632915a2d76ffd0d3e71e44c12e2c2628e8ea675caf"
CROWNS = np.array([[184,1127],[225,1127],[271,1127],[310,1128],[349,1128],
    [386,1128],[425,1128],[474,1127],[513,1127],[1500,1121],[1541,1121],
    [1589,1121],[1630,1121],[1670,1121],[1709,1121],[1750,1121],[1797,1121],[1838,1121]])
ROOFS = np.array([[[[133,940],[530,940]],[[165,923],[516,923]],[[231,882],[486,882]]],
                  [[[1474,928],[1869,928]],[[1499,913],[1851,913]],[[1518,868],[1800,868]]]])
LEVELS = ('shade', 'slab', 'cap')
# Archived control vertices from 02 record.py (ENU metres, six decimal places).
ARCH02 = [
    [[-93.848194, 13.531063, 5.598913], [-93.801076, 13.494318, 6.06248], [-93.662933, 13.386584, 6.494456], [-93.44318, 13.215206, 6.865403], [-93.156791, 12.991861, 7.15004], [-92.823285, 12.73177, 7.32897], [-92.465388, 12.452658, 7.39], [-92.107492, 12.173546, 7.32897], [-91.773985, 11.913455, 7.15004], [-91.487597, 11.69011, 6.865403], [-91.267843, 11.518732, 6.494456], [-91.1297, 11.410998, 6.06248], [-91.082583, 11.374253, 5.598913]],
    [[-90.56362, 10.96953, 5.598913], [-90.516502, 10.932785, 6.06248], [-90.378359, 10.825051, 6.494456], [-90.158605, 10.653673, 6.865403], [-89.872217, 10.430328, 7.15004], [-89.53871, 10.170237, 7.32897], [-89.180814, 9.891125, 7.39], [-88.822918, 9.612013, 7.32897], [-88.489411, 9.351922, 7.15004], [-88.203023, 9.128577, 6.865403], [-87.983269, 8.957198, 6.494456], [-87.845126, 8.849465, 6.06248], [-87.798008, 8.81272, 5.598913]],
    [[-87.279045, 8.407997, 5.598913], [-87.231928, 8.371252, 6.06248], [-87.093785, 8.263518, 6.494456], [-86.874031, 8.09214, 6.865403], [-86.587643, 7.868795, 7.15004], [-86.254136, 7.608704, 7.32897], [-85.89624, 7.329592, 7.39], [-85.538343, 7.05048, 7.32897], [-85.204837, 6.790389, 7.15004], [-84.918448, 6.567044, 6.865403], [-84.698695, 6.395665, 6.494456], [-84.560552, 6.287932, 6.06248], [-84.513434, 6.251186, 5.598913]],
    [[-83.994471, 5.846464, 5.598913], [-83.947353, 5.809718, 6.06248], [-83.80921, 5.701985, 6.494456], [-83.589457, 5.530607, 6.865403], [-83.303068, 5.307262, 7.15004], [-82.969562, 5.047171, 7.32897], [-82.611665, 4.768059, 7.39], [-82.253769, 4.488947, 7.32897], [-81.920263, 4.228856, 7.15004], [-81.633874, 4.005511, 6.865403], [-81.414121, 3.834132, 6.494456], [-81.275978, 3.726399, 6.06248], [-81.22886, 3.689653, 5.598913]],
    [[-80.709897, 3.284931, 5.598913], [-80.662779, 3.248185, 6.06248], [-80.524636, 3.140452, 6.494456], [-80.304883, 2.969074, 6.865403], [-80.018494, 2.745728, 7.15004], [-79.684988, 2.485638, 7.32897], [-79.327091, 2.206526, 7.39], [-78.969195, 1.927414, 7.32897], [-78.635688, 1.667323, 7.15004], [-78.3493, 1.443978, 6.865403], [-78.129546, 1.272599, 6.494456], [-77.991403, 1.164866, 6.06248], [-77.944285, 1.12812, 5.598913]],
    [[-77.425323, 0.723398, 5.598913], [-77.378205, 0.686652, 6.06248], [-77.240062, 0.578919, 6.494456], [-77.020308, 0.40754, 6.865403], [-76.73392, 0.184195, 7.15004], [-76.400413, -0.075895, 7.32897], [-76.042517, -0.355007, 7.39], [-75.68462, -0.634119, 7.32897], [-75.351114, -0.89421, 7.15004], [-75.064726, -1.117555, 6.865403], [-74.844972, -1.288934, 6.494456], [-74.706829, -1.396667, 6.06248], [-74.659711, -1.433413, 5.598913]],
    [[-74.140748, -1.838135, 5.598913], [-74.09363, -1.874881, 6.06248], [-73.955488, -1.982614, 6.494456], [-73.735734, -2.153993, 6.865403], [-73.449346, -2.377338, 7.15004], [-73.115839, -2.637428, 7.32897], [-72.757943, -2.91654, 7.39], [-72.400046, -3.195652, 7.32897], [-72.06654, -3.455743, 7.15004], [-71.780151, -3.679088, 6.865403], [-71.560398, -3.850467, 6.494456], [-71.422255, -3.9582, 6.06248], [-71.375137, -3.994946, 5.598913]],
    [[-70.856174, -4.399668, 5.598913], [-70.809056, -4.436414, 6.06248], [-70.670913, -4.544147, 6.494456], [-70.45116, -4.715526, 6.865403], [-70.164771, -4.938871, 7.15004], [-69.831265, -5.198962, 7.32897], [-69.473368, -5.478073, 7.39], [-69.115472, -5.757185, 7.32897], [-68.781965, -6.017276, 7.15004], [-68.495577, -6.240621, 6.865403], [-68.275823, -6.412, 6.494456], [-68.137681, -6.519733, 6.06248], [-68.090563, -6.556479, 5.598913]],
    [[-67.5716, -6.961201, 5.598913], [-67.524482, -6.997947, 6.06248], [-67.386339, -7.10568, 6.494456], [-67.166585, -7.277059, 6.865403], [-66.880197, -7.500404, 7.15004], [-66.546691, -7.760495, 7.32897], [-66.188794, -8.039606, 7.39], [-65.830898, -8.318718, 7.32897], [-65.497391, -8.578809, 7.15004], [-65.211003, -8.802154, 6.865403], [-64.991249, -8.973533, 6.494456], [-64.853106, -9.081266, 6.06248], [-64.805988, -9.118012, 5.598913]],
    [[7.464516, -64.775875, 5.563655], [7.512901, -64.812904, 6.036348], [7.654761, -64.921467, 6.476828], [7.880426, -65.094167, 6.855076], [8.174519, -65.319233, 7.145316], [8.516997, -65.581328, 7.327769], [8.884522, -65.862591, 7.39], [9.252046, -66.143854, 7.327769], [9.594524, -66.40595, 7.145316], [9.888617, -66.631016, 6.855076], [10.114283, -66.803716, 6.476828], [10.256142, -66.912279, 6.036348], [10.304527, -66.949308, 5.563655]],
    [[10.837451, -67.357149, 5.563655], [10.885837, -67.394178, 6.036348], [11.027696, -67.502742, 6.476828], [11.253361, -67.675441, 6.855076], [11.547454, -67.900508, 7.145316], [11.889932, -68.162603, 7.327769], [12.257457, -68.443866, 7.39], [12.624981, -68.725129, 7.327769], [12.96746, -68.987224, 7.145316], [13.261553, -69.212291, 6.855076], [13.487218, -69.38499, 6.476828], [13.629077, -69.493554, 6.036348], [13.677463, -69.530583, 5.563655]],
    [[14.210386, -69.938424, 5.563655], [14.258772, -69.975453, 6.036348], [14.400631, -70.084017, 6.476828], [14.626296, -70.256716, 6.855076], [14.920389, -70.481782, 7.145316], [15.262868, -70.743878, 7.327769], [15.630392, -71.025141, 7.39], [15.997917, -71.306404, 7.327769], [16.340395, -71.568499, 7.145316], [16.634488, -71.793566, 6.855076], [16.860153, -71.966265, 6.476828], [17.002012, -72.074829, 6.036348], [17.050398, -72.111857, 5.563655]],
    [[17.583322, -72.519699, 5.563655], [17.631707, -72.556728, 6.036348], [17.773566, -72.665291, 6.476828], [17.999232, -72.837991, 6.855076], [18.293325, -73.063057, 7.145316], [18.635803, -73.325153, 7.327769], [19.003327, -73.606416, 7.39], [19.370852, -73.887679, 7.327769], [19.71333, -74.149774, 7.145316], [20.007423, -74.37484, 6.855076], [20.233088, -74.54754, 6.476828], [20.374948, -74.656103, 6.036348], [20.423333, -74.693132, 5.563655]],
    [[20.956257, -75.100974, 5.563655], [21.004642, -75.138003, 6.036348], [21.146502, -75.246566, 6.476828], [21.372167, -75.419266, 6.855076], [21.66626, -75.644332, 7.145316], [22.008738, -75.906427, 7.327769], [22.376263, -76.18769, 7.39], [22.743787, -76.468953, 7.327769], [23.086266, -76.731049, 7.145316], [23.380358, -76.956115, 6.855076], [23.606024, -77.128814, 6.476828], [23.747883, -77.237378, 6.036348], [23.796268, -77.274407, 5.563655]],
    [[24.329192, -77.682248, 5.563655], [24.377578, -77.719277, 6.036348], [24.519437, -77.827841, 6.476828], [24.745102, -78.00054, 6.855076], [25.039195, -78.225607, 7.145316], [25.381673, -78.487702, 7.327769], [25.749198, -78.768965, 7.39], [26.116722, -79.050228, 7.327769], [26.459201, -79.312323, 7.145316], [26.753294, -79.53739, 6.855076], [26.978959, -79.710089, 6.476828], [27.120818, -79.818653, 6.036348], [27.169204, -79.855682, 5.563655]],
    [[27.702127, -80.263523, 5.563655], [27.750513, -80.300552, 6.036348], [27.892372, -80.409115, 6.476828], [28.118038, -80.581815, 6.855076], [28.41213, -80.806881, 7.145316], [28.754609, -81.068977, 7.327769], [29.122133, -81.35024, 7.39], [29.489658, -81.631503, 7.327769], [29.832136, -81.893598, 7.145316], [30.126229, -82.118664, 6.855076], [30.351894, -82.291364, 6.476828], [30.493753, -82.399927, 6.036348], [30.542139, -82.436956, 5.563655]],
    [[31.075063, -82.844798, 5.563655], [31.123448, -82.881827, 6.036348], [31.265307, -82.99039, 6.476828], [31.490973, -83.16309, 6.855076], [31.785066, -83.388156, 7.145316], [32.127544, -83.650251, 7.327769], [32.495069, -83.931514, 7.39], [32.862593, -84.212777, 7.327769], [33.205071, -84.474873, 7.145316], [33.499164, -84.699939, 6.855076], [33.72483, -84.872639, 6.476828], [33.866689, -84.981202, 6.036348], [33.915074, -85.018231, 5.563655]],
    [[34.447998, -85.426072, 5.563655], [34.496384, -85.463101, 6.036348], [34.638243, -85.571665, 6.476828], [34.863908, -85.744364, 6.855076], [35.158001, -85.969431, 7.145316], [35.500479, -86.231526, 7.327769], [35.868004, -86.512789, 7.39], [36.235528, -86.794052, 7.327769], [36.578007, -87.056147, 7.145316], [36.872099, -87.281214, 6.855076], [37.097765, -87.453913, 6.476828], [37.239624, -87.562477, 6.036348], [37.28801, -87.599506, 5.563655]]
]
ROOF02 = [
    [[[-89.880933, 16.14086, 26.2], [-61.025744, -6.080627, 26.2]], [[-88.012876, 17.075133, 26.5], [-62.976524, -2.205454, 26.5]], [[-84.998598, 18.006356, 32.0], [-69.026039, 5.705829, 32.0]]],
    [[[7.738348, -63.770049, 26.2], [36.593537, -85.991536, 26.2]], [[11.983273, -64.666212, 26.5], [37.019626, -83.9468, 26.5]], [[21.139006, -68.543991, 33.0], [37.111565, -80.844517, 33.0]]]
]

def require(condition, label):
    if not condition:
        raise ValueError(label)

def reference_edges(path):
    require(hashlib.sha256(path.read_bytes()).hexdigest() == PHOTO_HASH, 'Unexpected reference file')
    with Image.open(path) as image:
        require(image.size == (2048,1536), 'Bad reference dimensions')
        gray = np.asarray(image.convert('L'))
    result = []
    for x,y in CROWNS:
        # Contrast transitions from light plaster into the arch, then out again.
        g = gray[y+7:y+10].mean(0)
        dif = g[2:] - g[:-2]
        left = x-20 + int(np.argmin(dif[x-21:x-8]))
        right = x+8 + int(np.argmax(dif[x+7:x+20]))
        result.append([left,right])
    return np.array(result)

def project(points):
    x,y,z,heading,pitch,fov = CAM
    yaw,tilt,half = np.radians([heading,pitch,fov/2])
    e,n,u = np.moveaxis(np.asarray(points)-[x,y,z], -1, 0)
    forward = e*np.sin(yaw) + n*np.cos(yaw)
    depth = forward*np.cos(tilt) + u*np.sin(tilt)
    require(np.isfinite(depth).all() and (depth>0).all(), 'Bad vertex depth')
    k = (768 / np.tan(half)) / depth
    return np.stack([1024+k*(e*np.cos(yaw)-n*np.sin(yaw)),
                     768+k*(forward*np.sin(tilt)-u*np.cos(tilt))], axis=-1)

def contours(segments):
    # Recover all 18 chains from the 216 lower edges of spandrel quads.
    # Ordering does not depend on material, face winding or owner.
    segments = np.array(segments,dtype=float)
    require(segments.shape==(216,2,3), 'Expected 216 sea-facing spandrel edges')
    pixels = project(segments)
    edges = segments[np.argsort(pixels[:,:,0].mean(axis=1))].copy()
    flip = project(edges)[:,0,0] > project(edges)[:,1,0]
    edges[flip] = edges[flip,::-1]
    edges = edges.reshape(18,12,2,3)
    require(np.allclose(edges[:,1:,0],edges[:,:-1,1],rtol=0,atol=1e-5), 'Discontinuous arch')
    return np.concatenate([edges[:,:,0],edges[:,-1:,1]],axis=1)

def roof_lines(by_level):
    lines = []
    for key in LEVELS:
        spans = np.array(by_level[key],dtype=float)
        require(spans.shape==(2,2,3), 'Expected west and east roof line for '+key)
        spans = spans[np.argsort(project(spans)[:,:,0].mean(axis=1))]
        for span in spans:
            if project(span)[0,0] > project(span)[1,0]:
                span[:] = span[::-1].copy()
        lines.append(spans)
    return np.stack(lines,axis=1)

def untagged02(faces):
    # Extract the original decorative arches by plane, material and spandrel
    # height. Use seaward lower edge of canopy trim and upper edges of the
    # slab and cap trims (the tier boundaries visible on the front).
    segments = []
    by_level = {k:[] for k in LEVELS}
    t = np.radians(37.6)
    mat = np.array([[np.cos(t),np.sin(t),0],[-np.sin(t),np.cos(t),0],[0,0,1]])
    for f in faces:
        if f['owner'] not in ('w41461582','w26751270'):
            continue
        p = np.array(f['pts'])
        u,v,z = (p@mat).T
        if (f['tex']=='plaster' and v.max() < -45 and abs(v[0]-v[1])<.01 and
            np.max(np.abs(z[2:]-8.5))<1e-6 and z[:2].max()<7.5 and abs(z[0]-z[1])>.01):
            segments.append(p[:2])
        if np.ptp(u)<15 or np.ptp(v)>.001 or v.mean()>-35:
            continue
        for key,lo,hi in [('shade',26.2,26.38),('slab',26.25,26.5),('cap',31.7,32),('cap',32.7,33)]:
            if (abs(z.min()-lo)<1e-6 and abs(z.max()-hi)<1e-6 and
                (key!='shade' or u[1]>u[0])):
                by_level[key].append(p[np.abs(z-(lo if key=='shade' else hi))<1e-6])
    return contours(segments),roof_lines(by_level)

def tagged03(faces):
    by_level = {k:[] for k in LEVELS}
    segments = []
    for f in faces:
        key = f.get('measure')
        if key=='arch':
            segments.append(f['pts'][:2])
        elif key in by_level:
            by_level[key].append(f['pts'][:2])
    return contours(segments),roof_lines(by_level)

def metrics(values):
    dist = np.abs(np.asarray(values)).ravel()
    return dict(n=int(len(dist)),median=round(float(np.median(dist)),3),
                rms=round(float(np.mean(dist**2)**.5),3),max=round(float(dist.max()),3))

def residuals(delta):
    return dict(y=metrics(delta[...,1]),xy=metrics(np.linalg.norm(delta,axis=-1)))

def assess(mesh,obs):
    arcs,lines = map(project,mesh)
    require(arcs.shape==(18,13,2) and lines.shape==(2,3,2,2), 'Incomplete geometry')
    centres = arcs[:,6]
    edge = []
    for arch in arcs:
        target = arch[6,1]+8
        pair=[]
        for half in [arch[6::-1],arch[6:]]:
            require((np.diff(half[:,1])>0).all() and half[-1,1]>=target, 'Arc not intersected')
            pair.append(np.interp(target,half[:,1],half[:,0]))
        edge.append(pair)
    diff = np.array(edge)-obs
    roof = lines-ROOFS
    return dict(crowns=residuals(centres-CROWNS),edge_x=metrics(diff),
                width_x=metrics(np.diff(diff,axis=1)),roof=residuals(roof),
                roof_west=residuals(roof[0]),roof_east=residuals(roof[1]),
                crown_pixels=centres.round(2).tolist(),edge_x_pixels=np.round(edge,2).tolist(),
                roof_pixels=lines.round(2).tolist())

def load(path):
    return json.loads(path.read_bytes())['faces']

if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--kit',type=Path,default=Path(__file__).resolve().parent/'local-kit')
    parser.add_argument('--baseline-only',action='store_true')
    args=parser.parse_args()
    kit=args.kit
    obs=reference_edges(kit/'seafront.webp')
    old=kit/'d02.json'
    cached=np.array(ARCH02),np.array(ROOF02)
    if old.exists():
        mesh=untagged02(load(old))
        for full,saved in zip(mesh,cached):
            require(np.allclose(full,saved,rtol=0,atol=1e-6),'02 differs from reference vertices')
    else:
        mesh=cached
    result=dict(units='pixels',reference='2048x1536 seafront.webp',camera_enu_degrees=CAM,
                edge_x_source=obs.tolist(),baseline_source='d02.json' if old.exists() else 'cached 02 vertices',
                v02=assess(mesh,obs))
    if not args.baseline_only:
        result['v03']=assess(tagged03(load(kit/'detail.json')),obs)
    print(json.dumps(result,indent=2,allow_nan=False))
