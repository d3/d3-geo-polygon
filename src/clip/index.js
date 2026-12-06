import clipBuffer from "./buffer.js";
import clipRejoin from "./rejoin.js";
import {geoContains} from "d3-geo";
import {abs, degrees, epsilon, halfPi, pi} from "../math.js";
import {merge} from "d3-array";
import {cartesian, cartesianNormalize, spherical} from "../cartesian.js";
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
        // is the point inside the polygon? (the rings are in radians, and not closed)
        const contains = (point) => geoContains({type: "Polygon", coordinates: polygon.map(ringDegrees)}, pointDegrees(point));
        if (segments.length) {
          if (!polygonStarted) sink.polygonStart(), polygonStarted = true;
          clipRejoin(segments, sort, () => maybeInside(polygon, start) && contains(start), interpolate, sink);
        } else if (maybeInside(polygon, start) && edgeInside(polygon, start, next, contains)) {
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
    }

    return clip;
  };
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

// Is the clip edge inside a polygon that does not cross it? Test its start a,
// unless a is a vertex of the polygon. Then, if the first segment of the clip
// edge, from a to b, is an edge of the polygon, the polygon is on the same side
// when they go the same way; else, test the middle of that segment, which is
// not on the border of the polygon.
function edgeInside(polygon, a, b, contains) {
  let vertex = false;
  for (const ring of polygon) {
    for (let i = 0, n = ring.length; i < n; ++i) {
      if (pointEqual(ring[i], a)) {
        if (pointEqual(ring[(i + 1) % n], b)) return true;
        if (pointEqual(ring[(i + n - 1) % n], b)) return false;
        vertex = true;
      }
    }
  }
  if (!vertex) return contains(a);
  const u = cartesian(a), v = cartesian(b);
  return contains(spherical(cartesianNormalize([u[0] + v[0], u[1] + v[1], u[2] + v[2]])));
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
