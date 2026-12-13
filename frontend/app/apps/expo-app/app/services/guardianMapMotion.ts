// Runs inside the map document. A transition only begins when a new position arrives.
export const guardianMapMotion = String.raw`
function projectedMetres(from, to) {
  const radians = Math.PI / 180;
  const longitude = ((to[0] - from[0] + 540) % 360) - 180;
  return [longitude * Math.cos((from[1] + to[1]) * radians / 2) * 111195,
    (to[1] - from[1]) * 111195];
}

function mapDistance(from, to) {
  return Math.hypot(...projectedMetres(from, to));
}

function mapInterpolate(from, to, fraction) {
  const longitude = ((to[0] - from[0] + 540) % 360) - 180;
  return [((from[0] + longitude * fraction + 540) % 360) - 180, from[1] + (to[1] - from[1]) * fraction];
}

function nearestRoadPoint(position, points) {
  let best = null;
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1];
    const end = points[i];
    const [dx, dy] = projectedMetres(start, end);
    const [px, py] = projectedMetres(start, position);
    const segment = Math.hypot(dx, dy);
    if (segment === 0) continue;
    const along = Math.max(0, Math.min(1, (px * dx + py * dy) / (segment * segment)));
    const distance = Math.hypot(px - dx * along, py - dy * along);
    if (!best || distance < best.distance) {
      best = { index: i, point: mapInterpolate(start, end, along), along: length + segment * along, distance };
    }
    length += segment;
  }
  return best;
}

function markerJourney(from, to, road) {
  const start = nearestRoadPoint(from, road);
  const end = nearestRoadPoint(to, road);
  // Animate on the previous road only when both reports match it and the guardian advanced.
  if (start && end && start.distance <= 35 && end.distance <= 35 && end.along > start.along) {
    return [from, start.point, ...road.slice(start.index, end.index), end.point, to];
  }
  // Short GPS changes can move directly. A larger unmatched update snaps to its true position.
  return mapDistance(from, to) <= 35 ? [from, to] : [to];
}

function markerHeading(from, to) {
  const [east, north] = projectedMetres(from, to);
  return Math.atan2(east, north) * 180 / Math.PI;
}
`;
