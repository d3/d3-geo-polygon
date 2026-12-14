/*
 * Snyder’s equal-area projection of one face of a regular polyhedron
 *
 * Snyder, J. P. (1992), An Equal-Area Map Projection for Polyhedral Globes,
 * Cartographica 29(1), 10–21.
 *
 * Implemented for D3.js by Torben Jansen (2026),
 * https://observablehq.com/@toja/equal-area-polyhedral-globes
 *
 * The implementation follows Snyder’s equations, but rearranged so that
 * - the angles Az′, q, z aren’t calculated, only their sines and cosines;
 * - the inverse does not iterate.
 */
import {geoCentroid, geoProjection, geoRotation} from "d3-geo";
import {cartesian, cartesianCross, cartesianDegrees, cartesianDot, cartesianNormalize, spherical} from "./cartesian.js";
import {abs, acos, atan, atan2, cos, floor, hypot, min, pi, sin, sqrt, tan} from "./math.js";

const epsilon = 1e-14;

// The projection of a face, given its corners as unit vectors. forward takes a
// point of the sphere to the plane of the face, and inverse takes it back. The
// centre of the face is the origin of the plane, and the first corner is
// straight above it.
function snyderEqualAreaCore(vertices) {
  const n = vertices.length;
  const centre = cartesianNormalize(vertices.reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]]));
  const first = vertices[0];
  const d = cartesianDot(first, centre);
  const n0 = [first[0] - centre[0] * d, first[1] - centre[1] * d, first[2] - centre[2] * d];
  const north = cartesianNormalize(n0);
  const east = cartesianCross(north, centre);

  // Snyder’s constants. His triangle ABC has the centre A, a vertex B and the
  // midpoint C of an edge. The angle at A is 90° − θ. The angle at B is G.
  const sector = 2 * pi / n; // from vertex to vertex, 2 (90° − θ)
  const theta = pi / 2 - pi / n;
  const g = atan2(hypot(...n0), d); // the arc AB
  const G = atan(1 / (cos(g) * tan(pi / n))); // Napier: cos g = cot A cot G

  const cotTheta = 1 / tan(theta);
  const tanR = tan(g);
  const sinG = sin(G);
  const cosG = cos(G);
  const sinGCosR = sinG * cos(g);

  const sphereArea = G - theta; // (1)
  const scale = sqrt(sphereArea / (0.5 * tanR * tanR * sin(theta) * cos(theta))); // (3), (5)
  const side = scale * tanR; // AB in the plane, R′ tan g

  // Azimuths are clockwise from north, where the first vertex is. Each sector
  // starts at a vertex. Snyder turns a point into the first sector. The tables
  // turn it without an angle.
  const sines = [];
  const cosines = [];
  for (let i = 0; i < n; i++) {
    sines.push(sin(i * sector));
    cosines.push(cos(i * sector));
  }

  // sin(q / 2). The arc q goes from the centre to the edge at the azimuth Az.
  // (9) gives tan q, not q. With w = √(1 + tan² q):
  //   sin²(q / 2) = (1 − cos q) / 2 = tan² q / (2 w (w + 1))
  function sinHalfEdge(sinAzimuth, cosAzimuth) {
    const tanQ = tanR / (cosAzimuth + sinAzimuth * cotTheta); // (9)
    const w = sqrt(1 + tanQ * tanQ);
    return tanQ / sqrt(2 * w * (w + 1));
  }

  function forward(v) {
    // Replaces (13) and (14): cos z = d, Az = atan2(x, y).
    const d = cartesianDot(v, centre);
    if (d <= 0) return null;

    const x = cartesianDot(v, east);
    const y = cartesianDot(v, north);
    const r2 = x * x + y * y; // sin² z
    if (r2 < epsilon * epsilon) return [0, 0];

    const turned = atan2(x, y);
    const steps = floor(turned / sector);
    const i = (steps % n + n) % n;
    const sinStart = sines[i];
    const cosStart = cosines[i];

    // Az in the sector. The tables turn [x, y] to give sin Az and cos Az.
    const azimuth = turned - steps * sector;
    const r = sqrt(r2);
    const sinAz = (x * cosStart - y * sinStart) / r;
    const cosAz = (y * cosStart + x * sinStart) / r;

    const H = acos(sinAz * sinGCosR - cosAz * cosG); // (6)
    const area = azimuth + G + H - pi; // (7)

    // Replaces (8): Az′ = atan2(2 A, s² − 2 A cot θ). A is the area, s is the
    // side. The two arguments are c sin Az′ and c cos Az′. Then (10) becomes
    // d′ = c / s.
    const sinPlane = 2 * area; // c sin Az′
    const cosPlane = side * side - 2 * area * cotTheta; // c cos Az′

    // Replaces (11) and (12): ρ = d′ sin(z / 2) / sin(q / 2),
    // with sin²(z / 2) = sin² z / (2 (1 + cos z)).
    const sinHalfZ = sqrt(r2 / (2 * (1 + d)));
    const m = sinHalfZ / sinHalfEdge(sinAz, cosAz) / side / scale; // ρ / (c R′)

    // (15) and (16), turned back to the sector of the point.
    return [
      m * (sinPlane * cosStart + cosPlane * sinStart),
      m * (cosPlane * cosStart - sinPlane * sinStart)
    ];
  }

  function inverse(point) {
    const x = point[0] * scale;
    const y = point[1] * scale;
    if (x * x + y * y < epsilon * epsilon) return centre;

    const turned = atan2(x, y); // (17)
    const steps = floor(turned / sector);
    const i = (steps % n + n) % n;
    const sinStart = sines[i];
    const cosStart = cosines[i];

    // Replaces (17) and (18): the point in the first sector is
    // [ρ sin Az′, ρ cos Az′].
    const sinPlane = x * cosStart - y * sinStart;
    const cosPlane = y * cosStart + x * sinStart;

    // (19), multiplied by ρ sin Az′ to remove cot Az′.
    const across = cosPlane + sinPlane * cotTheta; // ρ (cos Az′ + sin Az′ cot θ)
    const area = side * side * sinPlane / (2 * across);

    // Replaces Newton’s method, (20) to (22). Put H = 180° + A − G − Az from
    // (7) into (6). The result is linear in sin Az and cos Az:
    //
    //   tan Az = (cos(G − A) − cos G) / (sin(G − A) − sin G cos g)
    //
    // The numerator and the denominator give sin Az and cos Az.
    // s and c are the sine and cosine of A / 2.
    const s = sin(area / 2);
    const c = cos(area / 2);
    const sinArea = 2 * s * c;
    const versine = 2 * s * s;
    const numerator = sinG * sinArea - cosG * versine;
    const denominator = sinG * (1 - versine) - cosG * sinArea - sinGCosR;
    const length = hypot(numerator, denominator);
    const sinAzimuth = numerator / length;
    const cosAzimuth = denominator / length;

    // Replaces (23): with (10) and (11), sin(z / 2) = sin(q / 2) across / s.
    // Then cos z = 1 − 2 sin²(z / 2) and sin z = 2 sin(z / 2) cos(z / 2).
    const sinHalfZ = min(1, sinHalfEdge(sinAzimuth, cosAzimuth) * across / side);
    const cosZ = 1 - 2 * sinHalfZ * sinHalfZ;
    const sinZ = 2 * sinHalfZ * sqrt(1 - sinHalfZ * sinHalfZ);

    // The point at the distance z and the azimuth Az, turned back to its sector.
    const e = sinZ * (sinAzimuth * cosStart + cosAzimuth * sinStart);
    const m = sinZ * (cosAzimuth * cosStart - sinAzimuth * sinStart);
    return [
      centre[0] * cosZ + east[0] * e + north[0] * m,
      centre[1] * cosZ + east[1] * e + north[1] * m,
      centre[2] * cosZ + east[2] * e + north[2] * m
    ];
  }

  return {forward, inverse};
}

// A face projection for the polyhedral projections: it takes the corners of a
// face in degrees, and returns a projection of that face, at scale 1, turned as
// the default gnomonic face projection: the centre of the face at the origin,
// and north up.
export default function(face) {
  const site = face.site || geoCentroid({type: "MultiPoint", coordinates: face});
  const rotate = [abs(site[1]) > 89.99999999 ? 0 : -site[0], -site[1]];
  const rotation = geoRotation(rotate);
  const vertices = face.map((v) => cartesianDegrees(rotation(v)));
  const {forward: project, inverse} = snyderEqualAreaCore(vertices);

  // The direction of the first corner as seen from the centre [1, 0, 0]: the
  // sine and cosine of its azimuth. The core has the first corner straight up.
  const [, east, north] = vertices[0], length = hypot(east, north);
  const sinA = east / length, cosA = north / length;

  const forward = (lambda, phi) => {
    const p = project(cartesian([lambda, phi]));
    return p ? [p[0] * cosA + p[1] * sinA, p[1] * cosA - p[0] * sinA] : [Infinity, Infinity];
  };

  forward.invert = (x, y) => spherical(inverse([x * cosA - y * sinA, y * cosA + x * sinA]));

  return geoProjection(forward)
    .scale(1)
    .translate([0, 0])
    .rotate(rotate);
}
