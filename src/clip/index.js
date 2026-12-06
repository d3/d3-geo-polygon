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
        drawn, // the rings of the polygon that are drawn whole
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
        drawn = [];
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
        } else if (maybeInside(polygon, start) && edgeInside(polygon, drawn, start, next, contains)) {
          if (!polygonStarted) sink.polygonStart(), polygonStarted = true;
          interpolate(null, null, 1, sink);
        }
        if (polygonStarted) sink.polygonEnd(), polygonStarted = false;
        segments = polygon = drawn = null;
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
      const subject = ring;

      ring.pop();
      polygon.push(ring);
      ring = null;

      if (!n) return;

      // No intersections.
      if (clean & 1) {
        if (ringSegments[0].length > 1) ringOut(subject, ringSegments[0]);
        return;
      }

      // Rejoin connected segments.
      // TODO reuse ringBuffer.rejoin()?
      if (n > 1 && clean & 2) ringSegments.push(ringSegments.pop().concat(ringSegments.shift()));

      // A segment that ends where it starts is a whole ring, which touches the
      // clip edge: draw it now. The other segments are rejoined along the clip edge.
      segments.push(ringSegments.filter((segment) => {
        if (!validSegment(segment)) return false;
        if (!pointEqual(segment[0], segment[segment.length - 1])) return true;
        ringOut(subject, segment);
      }));
    }

    // Draws a whole ring of the polygon (a closed segment).
    function ringOut(ring, segment) {
      drawn.push(ring);
      if (!polygonStarted) sink.polygonStart(), polygonStarted = true;
      sink.lineStart();
      for (let i = 0, m = segment.length - 1, point; i < m; ++i) sink.point((point = segment[i])[0], point[1]);
      sink.lineEnd();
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

// Must the clip edge be drawn, for a polygon that does not cross it? Yes if its
// start a is inside the polygon. If a is a vertex of the polygon, that test is
// not reliable. Then, if the first segment of the clip edge, from a to b, is an
// edge of a ring, the answer depends on their directions:
// - the same: the polygon and the clip polygon are on the same side, their
//   common border must be drawn once; draw the clip edge if the ring is not drawn.
// - opposite: they are on opposite sides, nothing must remain; draw the clip
//   edge if the ring is drawn, they cancel each other.
// Else, test the middle of that segment.
function edgeInside(polygon, drawn, a, b, contains) {
  let vertex = false;
  for (const ring of polygon) {
    for (let i = 0, n = ring.length; i < n; ++i) {
      if (pointEqual(ring[i], a)) {
        if (pointEqual(ring[(i + 1) % n], b)) return !drawn.includes(ring);
        if (pointEqual(ring[(i + n - 1) % n], b)) return drawn.includes(ring);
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
