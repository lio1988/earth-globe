"""Single-view check, approximate pinhole, fixed roll. Python 3, numpy, scipy.
Uses hand-picked pixel locations in the user-provided 2048x1536 frontal view
image(20270102-025249).webp, no source image required or embedded.
Model controls in metres from Pass4 and Lio Atlas (ODbL 1.0, © OpenStreetMap
contributors, https://www.openstreetmap.org/copyright). Local frame around
22.94091E 40.63234N with u across square, v inland at +37.6° from north.
u,v,z,x_pixel,y_pixel. OSM w41461582, w26751270, w37080247, w26751273,
w144215746, w26751274 and lawns of r16837073. Heights are hypotheses.
Comparisons below isolate frontage overhangs, not an actual screen capture.
Arch crowns are check points on the same photo, not independent surveys.
"""
import numpy as np
from scipy.optimize import least_squares
import argparse

marks = np.array([
    # W front outer
    [-82.9379671,-42.4684990,23,134,976],
    [-82.9379671,-42.4684990,0,159,1205],
    [-82.9379671,-42.4684990,8.5,148,1114],
    # W front inner
    [-49.2007964,-42.6971800,23,539,975],
    [-49.2007964,-42.6971800,0,548,1201],
    [-49.2007964,-42.6971800,8.5,542,1114],
    # E front inner
    [48.8502399,-46.4478341,23,1466,965],
    [48.8502399,-46.4478341,0,1459,1187],
    [48.8502399,-46.4478341,8.5,1463,1111],
    # E front outer
    [83.3258857,-46.3320678,23,1886,965],
    [83.3258857,-46.3320678,0,1868,1179],
    [83.3258857,-46.3320678,8.5,1875,1110],
    # W rear
    [-48.0023916,47.7595142,23,752,795],
    [-48.0023916,47.7595142,0,754,924],
    # E rear
    [48.9642939,50.6442913,23,1279,794],
    [48.9642939,50.6442913,0,1276,929],
    # Electra Palace
    [-39.3862343,65.5460491,20.2992,803,791],
    [-39.3862343,65.5460491,0,807,906],
    [-39.3862343,65.5460491,7.6584,806,864],
    [-31.9549133,79.8356205,20.2992,865,779],
    [-31.9549133,79.8356205,7.6584,866,851],
    [-17.4230229,86.9326652,20.2992,942,771],
    [-17.4230229,86.9326652,0,943,876],
    [-17.4230229,86.9326652,7.6584,942,842],
    # Olympion
    [13.8184474,91.6887698,23.5116,1095,774],
    [13.8184474,91.6887698,0,1095,879],
    [13.8184474,91.6887698,8.9992,1096,838],
    [30.3548580,80.9832509,23.5116,1171,779],
    [30.3548580,80.9832509,8.9992,1172,846],
    [38.5786571,63.2820450,23.5116,1230,790],
    [38.5786571,63.2820450,0,1229,911],
    [38.5786571,63.2820450,8.9992,1229,861],
    # Ground controls
    [-26.5252399,-48.4870882,0,724,1206],
    [-8.5911964,-39.3152902,0,920,1162],
    [-8.5576164,-48.3577407,0,913,1207],
    [7.8221077,-48.2879176,0,1089,1207],
    [7.8216063,-39.1358976,0,1086,1161],
    [26.7120152,-48.2191922,0,1280,1207],
    [-21.3555241,3.0081515,0,864,1017],
    [-21.2102979,-4.2103438,0,862,1039],
    [-10.1596800,44.8618960,0,968,931],
    [-10.0743437,37.5131838,0,964,947],
    [-20.6256557,37.3486312,0,885,947],
    [-20.2861987,8.3167423,0,876,1006],
    [19.5122408,8.5090381,0,1162,1006],
    [19.1660083,37.5497251,0,1133,947],
    [8.6146963,37.3851726,0,1068,947],
    [8.5226572,44.7287230,0,1067,931],
], dtype=float)
# Separate lawn controls in original GeoJSON ring and vertex order.
lawn = np.array([
    [-29.9625730397,-47.4900478005,0,686,1197],  # 1/2
    [-30.2400188925,-39.4343077124,0,706,1157],  # 1/3
    [-21.3555240787,3.0081514583,0,865,1019],  # 5/2
    [-21.2102978989,-4.2103437829,0,860,1041],  # 5/3
    [-27.3114211807,8.2046164590,0,825,1007],  # 6/0
    [-10.1596799850,44.8618960371,0,965,933],  # 6/2
    [-10.0743437003,37.5131837526,0,965,946],  # 6/3
    [-20.2861987139,8.3167423239,0,871,1007],  # 6/5
    [-26.7173351204,-42.6081690649,0,735,1182],  # 7/0
    [-20.3938938714,-9.7906876297,0,852,1055],  # 7/2
    [-26.5252398941,-48.4870882468,0,726,1207],  # 8/0
    [-26.5323349837,-45.8295243874,0,729,1192],  # 8/1
    [-8.5911963588,-39.3152902300,0,923,1159],  # 8/3
    [-8.5576164488,-48.3577407208,0,915,1207],  # 8/4
    [26.7120152500,-48.2191921685,0,1281,1207],  # 9/0
    [7.8216062816,-39.1358976243,0,1088,1159],  # 9/2
    [7.8221076830,-48.2879176112,0,1090,1207],  # 9/3
    [27.3543483313,-46.2108080299,0,1272,1190],  # 10/1
    [20.1219389633,-6.4950242764,0,1172,1054],  # 10/3
    [20.2579492558,-2.8862982853,0,1164,1041],  # 11/0
    [20.1194985434,4.3233988322,0,1164,1019],  # 11/1
    [8.5226572004,44.7287229585,0,1065,933],  # 14/2
    [8.6146963316,37.3851725608,0,1068,946],  # 14/3
    [19.5122408125,8.5090381301,0,1157,1006],  # 14/5
], dtype=float)

crowns = np.array([[184,1127],[225,1127],[271,1127],[310,1128],[349,1128],
    [386,1128],[425,1128],[474,1127],[513,1127],[1500,1121],[1541,1121],
    [1589,1121],[1630,1121],[1670,1121],[1709,1121],[1750,1121],[1797,1121],[1838,1121]])

def project(camera, controls):
    east,north,h,heading,pitch,vfov = camera
    axis,yaw,tilt,half = np.radians([37.6,heading,pitch,vfov/2])
    u,v,z = controls.T
    x = np.cos(axis)*u + np.sin(axis)*v - east
    y = -np.sin(axis)*u + np.cos(axis)*v - north
    z = z - h
    forward = x*np.sin(yaw) + y*np.cos(yaw)
    k = (768 / np.tan(half)) / (forward*np.cos(tilt) + z*np.sin(tilt))
    return np.c_[1024 + k*(x*np.cos(yaw)-y*np.sin(yaw)),
                 768 + k*(forward*np.sin(tilt) - z*np.cos(tilt))]

def footprint(inset,west):
    xyz = marks[:,:3].copy()
    xyz[:6,1] -= west
    xyz[3:6,0] += inset
    xyz[6:9,0] -= inset
    xyz[12:14,0] += inset
    xyz[14:16,0] -= inset
    return xyz

def apices(xyz,arch):
    result=[]
    for i in [0,6]:
        a,b = xyz[[i,i+3],:2]
        du,dv = b-a
        outward = np.array([dv,-du]) / np.hypot(du,dv)
        for t in (np.arange(9)+.5)/9:
            result.append([*(a+t*(b-a)+.32*outward),arch-1.11])
    return np.array(result)

def measure(name, diff):
    r = np.linalg.norm(diff, axis=1)
    print(f'{name} n={len(r)}, median {np.median(r):.2f}, RMS {np.mean(r**2)**.5:.2f}, max {np.max(r):.2f} px')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--camera',type=float,nargs=6,help="east north eye heading pitch vfov")
    parser.add_argument('--arcade',type=float,default=8.5,help="fascia plane in metres for predicted crowns")
    parser.add_argument('--side',type=float,default=3.75)
    parser.add_argument('--west',type=float,default=3.75)
    args = parser.parse_args()
    trial = footprint(args.side,args.west)
    def fit(controls, observations):
        cost = lambda cam:(project(cam,controls)-observations).ravel()
        return least_squares(cost,[-95,-128,58,37,-8,64],loss='soft_l1',f_scale=4).x

    views = [('24 ground controls only',fit(lawn[:,:3],lawn[:,3:])),
             ('Joint 32 building + 16 ground controls',fit(trial,marks[:,3:]))]
    if args.camera:
        views = [('Custom',args.camera)]
    for label,view in views:
        print(label)
        print('ENU, heading, pitch, vfov', np.round(view,8))
        measure('Lawn set A',project(view,lawn[:,:3])-lawn[:,3:])
        measure('Lawn set B',project(view,trial[32:])-marks[32:,3:])
        for name,profile in [('No projection',footprint(0,0)),('Trial projection',trial)]:
            measure(name+' building marks',project(view,profile[:32])-marks[:32,3:])
            measure(name+' crown check',project(view,apices(profile,args.arcade))-crowns)
