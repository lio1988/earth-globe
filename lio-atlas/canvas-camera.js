// North-up, unpitched camera for the software renderer. Coordinates use
// CSS pixels, with +Y north on the sphere and +Y down on the screen.
const rad = Math.PI / 180;
const tau = 2 * Math.PI;
const mercatorLimit = Math.atan(Math.sinh(Math.PI)) / rad;
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
function normal({lng, lat}) {
  const phi = lat * rad, lambda = lng * rad;
  return [Math.cos(phi)*Math.sin(lambda), Math.sin(phi), Math.cos(phi)*Math.cos(lambda)];
}
function mercator({lng, lat}) {
  const phi = Math.min(mercatorLimit, Math.max(-mercatorLimit, lat)) * rad;
  return {x: .5 + lng/360, y: .5 - Math.asinh(Math.tan(phi))/tau};
}

// Keep the same ground point under a cursor, or carry it from the previous
// touch midpoint to the new midpoint. The map centre can be off-screen-centre
// because the controls reserve more space on the left than on the right.
export function anchoredView(camera, targetZoom, from, to = from) {
  const zoom = Math.max(0, Math.min(19, targetZoom));
  if (camera.isGlobeRendering || camera.zoom < 5 || zoom < 4.2 ||
      (zoom === camera.zoom && from.x === to.x && from.y === to.y)) {
    return {zoom, center: camera.center};
  }
  const focus = camera.screenPointToMercatorCoordinate(from);
  const size = 512 * 2**zoom;
  const x = focus.x - (to.x - camera.centerPoint.x)/size;
  const y = focus.y - (to.y - camera.centerPoint.y)/size;
  // The flat map renders a single world. Do not pan to the opposite edge
  // when a finger reaches the date line.
  const lng = Math.min(180 - 1e-10, Math.max(-180, (x-.5)*360));
  const lat = Math.atan(Math.sinh(Math.PI*(1-2*y))) / rad;
  return {zoom, center: {lng, lat: Math.min(85, Math.max(-85, lat))}};
}

export function canvasCamera({width, height, center, zoom, padding = {}, globe = true}) {
  const {left = 0, right = 0, top = 0, bottom = 0} = padding;
  const centerPoint = {x: (width + left - right)/2, y: (height + top - bottom)/2};
  const worldSize = 512 * 2**zoom;
  const isGlobeRendering = globe && zoom < 4.2;
  const flatCenter = mercator(center);
  const phi = center.lat * rad, lambda = center.lng * rad;
  const out = normal(center);
  const east = [Math.cos(lambda), 0, -Math.sin(lambda)];
  const north = [-Math.sin(phi)*Math.sin(lambda), Math.cos(phi), -Math.sin(phi)*Math.cos(lambda)];

  // At overview zoom, dragging toward the poles must not enlarge the
  // planet beyond its fitted size at 30°. Ease back to the local Mercator
  // scale as the camera approaches the flat-map transition.
  const blend = Math.min(1, Math.max(0, (zoom - 2.8)/1.4));
  const localCos = Math.max(Math.cos(mercatorLimit * rad), Math.cos(phi));
  const fitCos = Math.max(Math.cos(30 * rad), localCos);
  const scaleCos = fitCos + (localCos - fitCos) * blend*blend*(3 - 2*blend);
  const focal = 1.5 * Math.max(1, height);
  const radius = worldSize / (tau * scaleCos);
  const distance = 1 + focal/radius;
  const cameraPosition = out.map(n => distance*n);

  function getRayDirectionFromPixel({x, y}) {
    const dx = x - centerPoint.x, dy = centerPoint.y - y;
    const length = Math.hypot(focal, dx, dy);
    return out.map((n, i) => (-focal*n + dx*east[i] + dy*north[i])/length);
  }

  function project(location) {
    if (!isGlobeRendering) {
      const p = mercator(location);
      return {
        x: centerPoint.x + worldSize*(p.x - flatCenter.x),
        y: centerPoint.y + worldSize*(p.y - flatCenter.y),
      };
    }
    const p = normal(location);
    const perspective = focal / (distance - dot(p, out));
    return {x: centerPoint.x + perspective*dot(p, east), y: centerPoint.y - perspective*dot(p, north)};
  }

  function isLocationOccluded(location) {
    // At the limb, the surface normal is perpendicular to the line of sight.
    return isGlobeRendering && dot(cameraPosition, normal(location)) < 1;
  }

  function screenPointToMercatorCoordinate(pixel) {
    if (!isGlobeRendering) {
      return {
        x: flatCenter.x + (pixel.x - centerPoint.x)/worldSize,
        y: flatCenter.y + (pixel.y - centerPoint.y)/worldSize,
      };
    }
    const ray = getRayDirectionFromPixel(pixel);
    const q = distance*distance - 1, b = -dot(cameraPosition, ray);
    const disc = b*b - q;
    if (b <= 0 || disc < 0) return null;
    const t = q / (b + Math.sqrt(disc));
    const [x, y, z] = cameraPosition.map((n, i) => n + t*ray[i]);
    return mercator({lng: Math.atan2(x, z)/rad, lat: Math.atan2(y, Math.hypot(x, z))/rad});
  }

  return {width, height, center, zoom, worldSize, centerPoint, pitch: 0, bearing: 0,
    isGlobeRendering, cameraPosition, getRayDirectionFromPixel,
    screenPointToMercatorCoordinate, project, isLocationOccluded};
}
