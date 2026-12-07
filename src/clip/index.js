import clipBuffer from "./buffer.js";
import clipRejoin from "./rejoin.js";
import {geoContains} from "d3-geo";
import {abs, atan2, degrees, epsilon, halfPi, max, min, pi} from "../math.js";
import {cartesian, cartesianCross, cartesianDot, cartesianNormalize, spherical} from "../cartesian.js";
import {merge} from "d3-array";
import pointEqual, {pointNear} from "../pointEqual.js";

export default function(pointVisible, clipLine, interpolate, [start, next], sort, {clipPoint = false} = {}) {
  if (typeof sort === "undefined") sort = compareIntersection;

  return function(sink) {
    const line = clipLine(sink);
    const ringBuffer = clipBuffer();
    const ringSink = clipLine(ringBuffer);
    let polygonStarted = false,
        polygon,
        segments,
        ring;

    const clip = {
      point,
      lineStart,
      lineEnd,
      polygonStart: function() {
        clip.point = pointRing;
        clip.lineStart = ringStart;
        clip.lineEnd = ringEnd;
        segments = [];
        polygon = [];
      },
      polygonEnd: function() {
        clip.point = point;
        clip.lineStart = lineStart;
        clip.lineEnd = lineEnd;
        segments = merge(segments);
        const open = !segments.every(closed);
        if (segments.length) {
          if (!polygonStarted) sink.polygonStart(), polygonStarted = true;
          clipRejoin(segments, sort, open && contains(polygon, start), interpolate, sink);
        }
        // no open segment: the clip edge is drawn whole, or not at all
        if (!open && edgeInside(polygon, start, next)) {
          if (!polygonStarted) sink.polygonStart(), polygonStarted = true;
          interpolate(null, null, 1, sink);
        }
        if (polygonStarted) sink.polygonEnd(), polygonStarted = false;
        segments = polygon = null;
      },
      sphere: () => (sink.polygonStart(), interpolate(null, null, 1, sink), sink.polygonEnd())
    };

    function point(lambda, phi) {
      if ((!clipPoint && !ring) || pointVisible(lambda, phi)) sink.point(lambda, phi);
    }

    function pointLine(lambda, phi) {
      line.point(lambda, phi);
    }

    function lineStart() {
      clip.point = pointLine;
      line.lineStart();
    }

    function lineEnd() {
      clip.point = point;
      line.lineEnd();
    }

    function pointRing(lambda, phi, close) {
      ring.push([lambda, phi]);
      ringSink.point(lambda, phi, close);
    }

    function ringStart() {
      ringSink.lineStart();
      ring = [];
    }

    function ringEnd() {
      pointRing(ring[0][0], ring[0][1], true);
      ringSink.lineEnd();

      const clean = ringSink.clean();
      const ringSegments = ringBuffer.result();
      const n = ringSegments.length;
      let m, segment, point;

      ring.pop();
      polygon.push(ring);
      ring = null;

      if (!n) return;

      // No intersections.
      if (clean & 1) {
        segment = ringSegments[0];
        if ((m = segment.length - 1) > 0) {
          polygon[polygon.length - 1].drawn = true;
          if (!polygonStarted) sink.polygonStart(), polygonStarted = true;
          sink.lineStart();
          for (let i = 0; i < m; ++i) sink.point((point = segment[i])[0], point[1]);
          sink.lineEnd();
        }
        return;
      }

      // Rejoin connected segments.
      // TODO reuse ringBuffer.rejoin()?
      if (n > 1 && clean & 2) ringSegments.push(ringSegments.pop().concat(ringSegments.shift()));

      segments.push(ringSegments.filter(validSegment));
      polygon[polygon.length - 1].drawn = ringSegments.some(closed);
    }

    return clip;
  };
}

// A closed segment is a ring drawn whole.
function closed(segment) {
  return validSegment(segment) && pointEqual(segment[0], segment[segment.length - 1]);
}

// A segment that stays at one place is not valid.
function validSegment(segment) {
  return segment.some((p) => !pointNear(p, segment[0]));
}

// Intersections are sorted along the clip edge. For both antimeridian cutting
// and circle clipping, the same comparison is used.
function compareIntersection(a, b) {
  return ((a = a.x)[0] < 0 ? a[1] - halfPi - epsilon : halfPi - a[1])
       - ((b = b.x)[0] < 0 ? b[1] - halfPi - epsilon : halfPi - b[1]);
}

// Does the polygon contain the point? (The rings are in radians, and not closed.)
function contains(polygon, point) {
  return maybeInside(polygon, point) && geoContains({type: "Polygon", coordinates: polygon.map(ringDegrees)}, pointDegrees(point));
}

// Is the clip edge inside a polygon that does not cross it? Looks at the first
// segment ab of the clip edge. If it runs along an edge of a ring, their
// directions tell. The same: the border is common and must be drawn once, by
// the clip edge unless the ring is drawn. Opposite: nothing must remain; the
// clip edge is drawn if the ring is, they cancel. Otherwise tests a point of ab
// that is not a vertex of the polygon.
function edgeInside(polygon, a, b) {
  const u = cartesian(a), v = cartesian(b), normal = cartesianNormalize(cartesianCross(u, v));
  // on the great circle of ab, a point is at an angle from a, towards b
  const on = (p) => abs(cartesianDot(normal, p)) < 1e-12;
  const at = (p) => atan2(cartesianDot(normal, cartesianCross(u, p)), cartesianDot(u, p));
  const end = at(v);
  // an edge to the west or to the east of ab cannot run along it
  const wide = abs(b[0] - a[0]) >= pi, west = min(a[0], b[0]) - 1e-12, east = max(a[0], b[0]) + 1e-12;
  for (const ring of polygon) {
    let p = ring[ring.length - 1];
    for (const q of ring) {
      if (wide || abs(q[0] - p[0]) >= pi || (max(p[0], q[0]) >= west && min(p[0], q[0]) <= east)) {
        const cp = cartesian(p), cq = cartesian(q);
        if (on(cp) && on(cq)) {
          // the edge pq (the short way) runs along ab if they overlap
          let s = at(cp), t = at(cq);
          if (s < t - pi) s += 2 * pi; else if (t < s - pi) t += 2 * pi;
          if (min(end, max(s, t)) - max(0, min(s, t)) > 1e-12) return s < t ? !ring.drawn : !!ring.drawn;
        }
      }
      p = q;
    }
  }
  let point, k = 1;
  do k /= 2, point = spherical(cartesianNormalize(u.map((x, i) => x + (v[i] - x) * k)));
  while (k > 1e-9 && polygon.some((ring) => ring.some((p) => pointNear(p, point))));
  return contains(polygon, point);
}

// A clockwise (small) polygon whose edges cross neither the point’s longitude
// nor the antimeridian, nor touch a pole, cannot contain the point.
function maybeInside(polygon, [x]) {
  let area = 0;
  for (const ring of polygon) {
    let a = ring[ring.length - 1];
    for (const b of ring) {
      if ((a[0] - x) * (b[0] - x) <= 0 || abs(b[0] - a[0]) >= pi || abs(b[1]) === halfPi) return true;
      area += a[0] * b[1] - b[0] * a[1];
      a = b;
    }
  }
  return area >= 0;
}

function pointDegrees([x, y]) {
  return [x * degrees, y * degrees];
}

function ringDegrees(ring) {
  return [...ring, ring[0]].map(pointDegrees);
}
