import clipBuffer from "./buffer.js";
import clipRejoin from "./rejoin.js";
import {geoContains} from "d3-geo";
import {abs, degrees, epsilon, halfPi, pi} from "../math.js";
import {merge} from "d3-array";
import pointEqual, {pointNear} from "../pointEqual.js";

export default function(pointVisible, clipLine, interpolate, [start, next, middle], sort, {clipPoint = false} = {}) {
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
        // the rings are in radians, and not closed
        const startInside = maybeInside(polygon, start)
          && geoContains({type: "Polygon", coordinates: polygon.map(ringDegrees)}, pointDegrees(start));
        if (segments.length) {
          if (!polygonStarted) sink.polygonStart(), polygonStarted = true;
          clipRejoin(segments, sort, startInside, interpolate, sink);
        }
        // no open segment: the clip edge is drawn whole, or not at all
        if (segments.every(closed) && edgeInside(polygon, start, next, middle, startInside)) {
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

// Is the clip edge inside a polygon that does not cross it? (The rings are in
// radians, and not closed.) If its first segment ab is an edge of a ring, their
// directions tell. The same: the border is common and must be drawn once, by
// the clip edge unless the ring is drawn. Opposite: nothing must remain; the
// clip edge is drawn if the ring is, they cancel. Otherwise test its start a,
// or the middle of ab if a is a vertex of the polygon.
function edgeInside(polygon, a, b, middle, startInside) {
  let vertex = false;
  for (const ring of polygon) {
    for (let i = 0, n = ring.length; i < n; ++i) {
      if (pointEqual(ring[i], a)) {
        if (pointEqual(ring[(i + 1) % n], b)) return !ring.drawn;
        if (pointEqual(ring[(i + n - 1) % n], b)) return !!ring.drawn;
        vertex = true;
      }
    }
  }
  return vertex ? geoContains({type: "Polygon", coordinates: polygon.map(ringDegrees)}, pointDegrees(middle)) : startInside;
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
