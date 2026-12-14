/*
 * CALM, the Conformal AuthaGraph-Like Map, by Farhan Adrian (2019): Lee’s
 * conformal projection of the tetrahedron, laid out like Hajime Narukawa’s
 * AuthaGraph as a strip of four triangles, which wraps around horizontally.
 */
import {geoInterpolate as interpolate, geoProjectionMutator as projectionMutator} from "d3-geo";
import {cartesian, cartesianDot as dot, sphericalDegrees} from "./cartesian.js";
import clipPolygon from "./clip/polygon.js";
import {abs, asin, atan2, degrees, epsilon, floor, hypot, max, min, radians, round, sqrt} from "./math.js";
import {leeRaw, w1} from "./tetrahedralLee.js";

// The side and the height of the triangles of Lee’s projection.
const side = w1 * sqrt(3), height = 1.5 * w1;

// The vertices of the tetrahedron, in their order along the strip, alternately
// on its top and bottom edges. In the default aspect, they are in the Atlantic,
// Indian, Arctic and South Pacific oceans.
const a = sqrt(2 / 3), b = sqrt(2) / 3;
const vertices = [[-1 / 3, 0, 2 * b], [-1 / 3, -a, -b], [1, 0, 0], [-1 / 3, a, -b]];

// The faces, in their order along the strip. Face n points up if n is even,
// down if it is odd; its apex is vertex n, and its base joins the vertices n-1
// and n+1. In its frame [center, ex, ey], the apex is in the direction of ex,
// and Lee’s projection puts it at the corner [w1, 0]; ey is on the side of the
// corner that follows counterclockwise.
const faces = vertices.map((apex, n) => {
  const opposite = vertices[(n + 2) % 4],
    left = vertices[(n + 3) % 4],
    right = vertices[(n + 1) % 4],
    sign = n % 2 ? -1 : 1;
  return [
    opposite.map((v) => -v),
    apex.map((v, i) => (v + opposite[i] / 3) * 3 / sqrt(8)),
    left.map((v, i) => sign * (v - right[i]) * sqrt(3 / 8))
  ];
});

// At shift 0, face 0 is in the middle of the map. The shift moves the map
// horizontally, as a fraction of its width.
export function calmRaw(shift) {
  function forward(lambda, phi) {
    const p = cartesian([lambda, phi]);

    // the face opposite the farthest vertex
    let n = 0, d = dot(p, vertices[0]);
    for (let i = 1; i < 4; ++i) {
      const di = dot(p, vertices[i]);
      if (di < d) (n = i), (d = di);
    }
    n = (n + 2) % 4;

    const [center, ex, ey] = faces[n],
      sign = n % 2 ? -1 : 1,
      [u, v] = leeRaw(atan2(dot(p, ex), dot(p, center)), asin(dot(p, ey))),
      // the triangle is centered at [n side / 2, ∓height / 6], its apex up or down
      x = n * side / 2 - sign * v + 2 * side * shift;
    return [x - 2 * side * floor((x + side) / (2 * side)), sign * (u - height / 6)];
  }

  forward.invert = function (x, y) {
    if (abs(y) > height / 2) return null;
    x = x / side - 2 * shift;

    // The edges of the triangles are on the lines where x - t / 2 + 1 / 4 or
    // x + t / 2 + 3 / 4 is an integer; n counts the edges on the left.
    const t = y / height,
      n = floor(x - t / 2 + 1 / 4) + floor(x + t / 2 + 3 / 4),
      sign = n % 2 ? -1 : 1,
      [center, ex, ey] = faces[n & 3],
      // back to the triangle of Lee’s projection, then to the sphere
      [lambda, phi] = leeRaw.invert(sign * y + height / 6, sign * (n / 2 - x) * side),
      p = cartesian([lambda, phi]);
    return [
      atan2(
        p[0] * center[1] + p[1] * ex[1] + p[2] * ey[1],
        p[0] * center[0] + p[1] * ex[0] + p[2] * ey[0]
      ),
      asin(p[0] * center[2] + p[1] * ex[2] + p[2] * ey[2])
    ];
  };

  return forward;
}

// The clip polygon is the frame of the map, moved inside by e, and brought
// back to the sphere. The side edges are curves on the sphere, sampled until
// the arcs between samples stay within e / 2 of them. The inverse is imprecise
// near the vertices: the polygon goes around each vertex through points moved
// from it toward the center of each face that meets there (as in the outline
// of the polyhedral projections).
function clipCalm(shift) {
  const raw = calmRaw(shift),
    e = 1e-4,
    r = 2e-3, // the side edges keep this far from the vertices
    points = [];

  // adds the point [x, y] of the plane to the polygon
  function sample(x, y) {
    const p = raw.invert(x, y);
    points.push([[p[0] * degrees, p[1] * degrees], [x, y]]);
    return points[points.length - 1][0];
  }

  // around the vertex n, through the faces n-1, n and n+1
  for (let n = 0; n < 4; ++n) {
    const vertex = sphericalDegrees(vertices[n]);
    for (const f of [n + 3, n, n + 1]) {
      const p = interpolate(vertex, sphericalDegrees(faces[f % 4][0]))(epsilon),
        q = raw(p[0] * radians, p[1] * radians);
      if (abs(q[0]) < side - e / 2) points.push([p, q]); // not on the cut
    }
  }

  for (const x of [-side + e, side - e]) {
    // the horizontal distance from the side to each vertex; vertex n is at
    // x = n side / 2 + 2 side shift (modulo 2 side), on the top edge if n is
    // even, on the bottom edge if it is odd
    const dx = [0, 1, 2, 3].map((n) => {
      const d = n * side / 2 + 2 * side * shift - x;
      return abs(d - 2 * side * round(d / (2 * side)));
    });

    // the distance from the part [y0, y1] of the side to the nearest vertex
    const distance = (y0, y1) =>
      min(...dx.map((d, n) => hypot(d, n % 2 ? y0 + height / 2 : height / 2 - y1)));

    // Near a vertex, the projection varies on the scale of the distance to the
    // vertex, and an arc can stray from the side away from its midpoint.
    const refine = (y0, p0, y1, p1, depth) => {
      const m = interpolate(p0, p1)(0.5);
      if (
        depth > 0 &&
        (y1 - y0 > distance(y0, y1) / 2 || abs(raw(m[0] * radians, m[1] * radians)[0] - x) > e / 2)
      ) {
        const y = (y0 + y1) / 2,
          p = sample(x, y);
        refine(y0, p0, y, p, depth - 1);
        refine(y, p, y1, p1, depth - 1);
      }
    };

    let y0 = -height / 2 + e,
      y1 = height / 2 - e;
    dx.forEach((d, n) => {
      if (d < r) {
        if (n % 2) y0 = max(y0, -height / 2 + sqrt(r * r - d * d));
        else y1 = min(y1, height / 2 - sqrt(r * r - d * d));
      }
    });

    const N = 16;
    let y = y0,
      p = sample(x, y);
    for (let i = 1; i <= N; ++i) {
      const yi = y0 + ((y1 - y0) * i) / N,
        pi = sample(x, yi);
      refine(y, p, yi, pi, 12);
      (y = yi), (p = pi);
    }
  }

  // in their order along the frame, clockwise from the bottom left corner
  const along = ([x, y]) => {
    const left = x + side, right = side - x, bottom = y + height / 2, top = height / 2 - y;
    switch (min(left, right, bottom, top)) {
      case left: return bottom;
      case top: return height + left;
      case right: return height + 2 * side + top;
      default: return 2 * height + 2 * side + right;
    }
  };
  points.sort((a, b) => along(a[1]) - along(b[1]));
  const ring = points.map(([p]) => p);
  ring.push(ring[0]);
  return clipPolygon({type: "Polygon", coordinates: [ring]});
}

export default function () {
  let shift = -0.072;
  const m = projectionMutator(calmRaw),
    p = m(shift);

  // sets the clip polygon, and centers the map on the translate point
  function shifted(p) {
    const c = calmRaw(shift).invert(0, 0);
    return p.preclip(clipCalm(shift)).center([c[0] * degrees, c[1] * degrees]);
  }

  p.shift = function (_) {
    return arguments.length ? shifted(m((shift = +_))) : shift;
  };

  // The aspect of Justin Kunimune’s map designer: latitude 77°, longitude
  // 143°, central meridian −163°.
  return shifted(p)
    .rotate([-143, -77, -17])
    .scale(197.6);
}
