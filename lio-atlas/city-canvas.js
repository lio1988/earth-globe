// The live city on the Canvas renderer (canvas-map.js), for browsers without
// WebGL: the same lines, aircraft, camera pins and places as city-layers.js,
// drawn in screen pixels.
//
// A painter receives { features, project, zoom, selected } and returns the areas
// that answer to a click, the topmost last: { x, y, r, feature } for a point and
// { line, r, feature } for a road. project() gives null behind the globe.
import { TRAFFIC_COLORS } from './traffic.js';
import { CAMERA_BLUE, ICON, PLANE_COLORS, ROAD, SCALE, beam, camera, place, plane } from './city-layers.js';

/** Value between [zoom, value] stops, with MapLibre's interpolation. Base 1 is linear. */
export function atZoom(stops, zoom, base = 1) {
  const last = stops.length - 1;
  if (zoom <= stops[0][0]) return stops[0][1];
  if (zoom >= stops[last][0]) return stops[last][1];
  const next = stops.findIndex(([at]) => at > zoom), [from, low] = stops[next - 1], [to, high] = stops[next];
  const part = base === 1 ? (zoom - from) / (to - from) : (base ** (zoom - from) - 1) / (base ** (to - from) - 1);
  return low + (high - low) * part;
}

/** Move a line sideways, to the right of its direction, as MapLibre's line-offset does. */
export function shiftLine(points, distance) {
  if (!distance) return points;
  return points.map((point, index) => {
    const before = points[Math.max(0, index - 1)], after = points[Math.min(points.length - 1, index + 1)];
    const dx = after.x - before.x, dy = after.y - before.y, length = Math.hypot(dx, dy);
    return length ? { x: point.x - dy / length * distance, y: point.y + dx / length * distance } : point;
  });
}

export function paintTraffic(context, { features, project, zoom }) {
  if (zoom < 9) return [];
  const areas = [], side = atZoom(ROAD.side, zoom, ROAD.base);
  const width = rank => atZoom(ROAD.width.map(([at, least, step]) => [at, least + step * rank]), zoom, ROAD.base);
  context.lineCap = context.lineJoin = 'round';
  // The heaviest traffic is drawn last, over everything else.
  for (const level of [1, 2, 3]) {
    context.strokeStyle = TRAFFIC_COLORS[level];
    for (const feature of features) {
      const { level: own, rank, oneway } = feature.properties;
      if (own !== level) continue;
      const points = feature.geometry.coordinates.map(project);
      if (points.includes(null)) continue;
      const line = shiftLine(points, oneway ? 0 : side), size = width(rank);
      context.beginPath();
      line.forEach(({ x, y }, index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
      if (level > 1) { context.globalAlpha = .2; context.lineWidth = size * 2 + 5; context.stroke(); }
      context.globalAlpha = level === 1 ? .72 : 1; context.lineWidth = size; context.stroke();
      if (zoom >= 11) areas.push({ line, r: size / 2, feature });
    }
  }
  return areas;
}

/** One icon around its point, turned clockwise from north. */
function stamp(context, draw, { x, y }, size, scale, degrees = 0) {
  context.save();
  context.translate(x, y); context.rotate(degrees * Math.PI / 180);
  context.scale(scale, scale); context.translate(-size / 2, -size / 2);
  draw(context, size);
  context.restore();
}

const placed = (features, project) => features.map(feature => ({ feature, at: project(feature.geometry.coordinates) })).filter(({ at }) => at);

export function paintAircraft(context, { features, project, zoom }) {
  const scale = atZoom(SCALE.plane, zoom), air = plane(PLANE_COLORS.air), ground = plane(PLANE_COLORS.ground);
  return placed(features, project).map(({ feature, at }) => {
    stamp(context, feature.properties.ground ? ground : air, at, ICON.plane, scale, feature.properties.track);
    return { ...at, r: ICON.plane * scale / 2, feature };
  });
}

export function paintPlaces(context, { features, project, zoom }) {
  const scale = atZoom(SCALE.place, zoom), shown = features.filter(({ properties }) => Math.floor(zoom) >= properties.from);
  // The best known one is drawn last, on top.
  return placed(shown, project).sort((a, b) => a.feature.properties.fame - b.feature.properties.fame).map(({ feature, at }) => {
    stamp(context, place(feature.properties.icon), at, ICON.place, scale);
    return { ...at, r: ICON.place * scale / 2, feature };
  });
}

export function paintCameras(context, { features, project, zoom, selected = '' }) {
  const pins = placed(features, project), scale = atZoom(SCALE.camera, zoom);
  if (zoom >= SCALE.beam[0][0]) {
    for (const { feature, at } of pins) {
      if (Number.isFinite(feature.properties.heading)) stamp(context, beam, at, ICON.beam, atZoom(SCALE.beam, zoom), feature.properties.heading);
    }
  }
  const chosen = pins.find(({ feature }) => feature.properties.id === selected);
  if (chosen) {
    context.beginPath(); context.arc(chosen.at.x, chosen.at.y, 21, 0, 7);
    context.globalAlpha = .28; context.fillStyle = CAMERA_BLUE; context.fill();
    context.globalAlpha = 1; context.lineWidth = 2; context.strokeStyle = CAMERA_BLUE; context.stroke();
  }
  // Live video on top of a neighbour.
  return pins.sort((a, b) => Number(a.feature.properties.live) - Number(b.feature.properties.live)).map(({ feature, at }) => {
    stamp(context, camera(feature.properties.live), at, ICON.camera, scale);
    return { ...at, r: 12.5 * scale, feature };
  });
}
