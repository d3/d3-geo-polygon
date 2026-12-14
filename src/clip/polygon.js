import {pairs} from "d3-array";
import {geoTransform} from "d3-geo";
import clip from "./index.js";
import {abs, atan2, cos, max, radians, round, sign, sin, sqrt} from "../math.js";
import {cartesian, cartesianCross, cartesianDot, spherical} from "../cartesian.js";
import {edgeOrVertexCrossing, equal, loopContains} from "../predicates.js";
import pointEqual from "../pointEqual.js";

const clipNone = (stream) => stream;

// clipPolygon
export default function (geometry) {
  let clipPoint = true;

  function clipGeometry(geometry) {
    if (geometry.type === "Polygon") geometry = {type: "MultiPolygon", coordinates: [geometry.coordinates]};
    if (geometry.type !== "MultiPolygon") return clipNone;
    // one clip per ring; a hole is wound the other way, so its clip cuts it out
    // (a ring without area is ignored, and its polygon with it if it is the exterior)
    const clips = geometry.coordinates.filter(([exterior]) => hasArea(exterior)).map((polygon) => polygon.filter(hasArea).map((ring) => {
      ring = ringRadians(ring);
      const segments = pairs(ring.map(cartesian), (from, to) => ({from, to, bound: bound(from, to)}));
      // consistent with the crossings; the ring is clockwise
      const contains = loopContains(segments.map((s) => s.from).reverse());
      const pointVisible = (lambda, phi) => contains(cartesian([lambda, phi]));
      return clip(
        pointVisible,
        clipLine(segments, pointVisible),
        interpolate(segments, ring),
        [ring[0], ring.find((p) => !pointEqual(p, ring[0]))], // the start of the clip edge, and its next vertex
        clipPolygonSort,
        {clipPoint}
      );
    }));

    function clipPolygon(stream) {
      // The clips of several polygons draw the rings of a polygon together: it
      // starts when the first of them draws, and ends when they have all ended.
      let polygon = false, started = false;
      const shared = clips.length < 2 ? stream : geoTransform({
        polygonStart: () => { if (!started) stream.polygonStart(), started = true; },
        polygonEnd: () => { if (!polygon) stream.polygonEnd(), started = false; }
      }).stream(stream);
      const clipstream = clips.map((rings) => rings.reduceRight((sink, clip) => clip(sink), shared));
      return {
        point(lambda, phi) {
          clipstream.forEach((clip) => clip.point(lambda, phi));
        },
        lineStart() {
          clipstream.forEach((clip) => clip.lineStart());
        },
        lineEnd() {
          clipstream.forEach((clip) => clip.lineEnd());
        },
        polygonStart() {
          polygon = true;
          clipstream.forEach((clip) => clip.polygonStart());
        },
        polygonEnd() {
          clipstream.forEach((clip) => clip.polygonEnd());
          polygon = false;
          if (started) stream.polygonEnd(), started = false;
        },
        sphere() {
          clipstream.forEach((clip) => clip.sphere());
        },
      };
    }

    clipPolygon.polygon = (_) => _ !== undefined ? clipGeometry(geometry = _) : geometry;
    clipPolygon.clipPoint = (_) => _ !== undefined ? ((clipPoint = !!_), clipGeometry(geometry)) : clipPoint;

    return clipPolygon;
  }

  return clipGeometry(geometry);
}

// A ring needs three different vertices to have an area.
function hasArea(ring = []) {
  const a = ring[0], b = ring.find((p) => !pointEqual(p, a));
  return ring.some((p) => !pointEqual(p, a) && !pointEqual(p, b));
}

// wrap longitudes to [-180°, 180°], as d3-geo does for the clipped geometries;
// the last point of a ring is its first, whatever its coordinates
function ringRadians(ring) {
  ring = ring.map(([x, y]) => [(abs(x) > 180 ? x - round(x / 360) * 360 : x) * radians, y * radians]);
  ring[ring.length - 1] = ring[0];
  return ring;
}

// The bounding sphere of the arc from a to b (unit vectors); its diameter is the chord [a, b].
function bound(a, b) {
  const u = b[0] - a[0], v = b[1] - a[1], w = b[2] - a[2];
  return {center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], radius: sqrt(u * u + v * v + w * w) / 2};
}

// Can arcs with bounding spheres a and b touch?
function overlap(a, b) {
  const x = a.center[0] - b.center[0], y = a.center[1] - b.center[1], z = a.center[2] - b.center[2];
  const r = a.radius + b.radius + 1e-9;
  return x * x + y * y + z * z <= r * r;
}

// A tree of the bounding spheres of the segments, to skip the segments that an
// arc cannot touch. The tree is a binary heap: sphere k, counted from 1, bounds
// spheres 2k and 2k + 1; the last n spheres are those of the n segments. The
// search lists the segments whose enclosing spheres all overlap the sphere c.
function boundingTree(segments) {
  const n = segments.length, spheres = [...Array(n), ...segments.map((s) => s.bound)];
  for (let k = n - 1; k > 0; --k) {
    const a = spheres[2 * k], b = spheres[2 * k + 1];
    spheres[k] = bound(a.center, b.center);
    spheres[k].radius += max(a.radius, b.radius);
  }
  return (c) => {
    const found = [];
    let k = 1;
    do {
      if (k < n && overlap(c, spheres[k])) k *= 2; // look into the two halves
      else {
        if (k >= n) found.push(k - n);
        // the next sphere that is not in sphere k
        ++k;
        while (!(k & 1)) k >>= 1;
      }
    } while (k > 1);
    return found;
  };
}

// Intersections are sorted along the clip edge: by segment, then by distance
// from the start of the segment.
function clipPolygonSort(a, b) {
  (a = a.x), (b = b.x);
  return a.index - b.index || a.t - b.t;
}

function interpolate(segments, ring) {
  return (from, to, direction, stream) => {
    if (from == null) {
      stream.lineStart();
      ring.slice(0, -1).forEach((point) => stream.point(point[0], point[1])); // the ring is closed
      stream.lineEnd();
    } else if (from.index != null && to.index != null && (from.index !== to.index || from.t > to.t)) {
      // the vertices from segment from.index to segment to.index (a full turn if equal)
      const n = segments.length;
      let i = from.index;
      do {
        const point = spherical(direction > 0 ? segments[i].to : segments[i].from);
        stream.point(point[0], point[1]);
      } while ((i = (i + direction + n) % n) !== to.index);
    }
  };
}

// Geodesic coordinates for two 3D points.
function clipPolygonDistance(a, b) {
  const axb = cartesianCross(a, b);
  return atan2(sqrt(cartesianDot(axb, axb)), cartesianDot(a, b));
}

// Where arcs ab and cd cross: a shared vertex, else the intersection of their
// great circles, else (if collinear) a point of their overlap.
function crossingPoint(a, b, c, d) {
  for (const p of [a, b]) if (equal(p, c) || equal(p, d)) return p;
  const m = cartesianCross(a, b), n = cartesianCross(c, d), x = cartesianCross(m, n);
  if (cartesianDot(x, x) > 1e-24 * cartesianDot(m, m) * cartesianDot(n, n)) {
    return cartesianDot(x, a) + cartesianDot(x, b) < 0 ? x.map((v) => -v) : x;
  }
  const on = (p, from, to) => clipPolygonDistance(from, p) + clipPolygonDistance(p, to) <= clipPolygonDistance(from, to) + 1e-12;
  for (const p of [c, d, a, b]) if (on(p, a, b) && on(p, c, d)) return p;
  return b;
}

// Does the last line end at the position of p on the clip edge? (The same place
// is not enough: the clip edge can pass there twice.)
function endsAt(lines, p) {
  const line = lines[lines.length - 1], q = line && line[line.length - 1];
  return q && p[2] === q[2] && abs(p[3] - q[3]) < 1e-12;
}

function clipLine(segments, pointVisible) {
  const search = boundingTree(segments);
  return function (stream) {
    let point0, lambda00, phi00, v00, v0, clean, line, exit0, rejoin, lines = [];
    return {
      lineStart() {
        point0 = null;
        exit0 = rejoin = null;
        clean = 1;
        line = [];
      },
      lineEnd() {
        if (v0) lines.push(line);
        lines.forEach((line) => {
          stream.lineStart();
          line.forEach((point) => stream.point(...point)); // can have 4 dimensions
          stream.lineEnd();
        });
        lines = [];
      },
      point(lambda, phi, close) {
        if (cos(lambda) == -1) lambda -= sign(sin(lambda)) * 1e-5; // move away from -180/180 https://github.com/d3/d3-geo/pull/108#issuecomment-323798937
        if (close) (lambda = lambda00), (phi = phi00);
        let point = cartesian([lambda, phi]);
        let v = v0;
        if (point0) {
          const intersections = [];
          const c = bound(point0, point);
          for (const i of search(c)) {
            const s = segments[i];
            if (overlap(c, s.bound) && edgeOrVertexCrossing(point0, point, s.from, s.to)) {
              const x = crossingPoint(point0, point, s.from, s.to), p = spherical(x);
              const end = clipPolygonDistance(x, s.to) < 1e-12; // the end of a segment is the start of the next one
              intersections.push({distance: clipPolygonDistance(point0, x), point: [p[0], p[1], end ? (i + 1) % segments.length : i, end ? 0 : clipPolygonDistance(s.from, x)]});
            }
          }
          if (intersections.length) {
            clean = 0;
            intersections.sort((a, b) => a.distance - b.distance);
            for (const {point: p} of intersections) {
              v = !v;
              // a line that comes back where it left has not left
              if (v) line = endsAt(lines, p) ? lines.pop() : [p];
              // drop zero-length pieces (the line only touches the polygon)
              else if (!line.every((q) => abs(q[0] - p[0]) < 1e-12 && abs(q[1] - p[1]) < 1e-12)) {
                line.push(p);
                lines.push(line);
              }
              // (a ring that starts with such a piece starts outside)
              else if (v00 && !lines.length) exit0 = p, v00 = false;
            }
          }
          // and when the ring closes, it leaves at the same place
          if (v && close && exit0) v = false, line.push(exit0), lines.push(line);
          if (v) line.push([lambda, phi]);
          // likewise, a ring that leaves at its end and comes back at its start is rejoined
          else if (close && lines.length) rejoin = endsAt(lines, lines[0][0]);
        } else {
          v00 = v = pointVisible((lambda00 = lambda), (phi00 = phi));
          if (v) line = [[lambda, phi]];
        }
        point0 = point;
        v0 = v;
      },
      // Rejoin first and last segments if there were intersections and the first
      // and last points were visible, or if the ring comes back where it left.
      clean() {
        return clean | ((rejoin || (v00 && v0)) << 1);
      }
    };
  };
}
