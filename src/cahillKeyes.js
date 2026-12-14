/*
 * Cahill-Keyes projection
 *
 * Implemented in Perl by Mary Jo Graça (2011)
 *
 * Ported to D3.js by Enrico Spinielli (2013)
 *
 */
import { abs, cos, degrees, epsilon, hypot, pi, radians, sin, sign, sqrt, tan } from "./math.js";
import { cartesian, cartesianCross, cartesianDegrees, cartesianDot, sphericalDegrees } from "./cartesian.js";
import polyhedral from "./polyhedral/index.js";
import { geoCentroid as centroid, geoProjection as projection } from "d3-geo";
import {solve2d} from "./newton.js";

export default function(faceProjection) {
  faceProjection =
    faceProjection ||
    ((face) => cahillKeyesProjection(face).scale(1));

  const octa = [[0, 90], [-90, 0], [0, 0], [90, 0], [180, 0], [0, -90]];

  const octahedron = [
    [0, 2, 1],
    [0, 3, 2],
    [5, 1, 2],
    [5, 2, 3],
    [0, 1, 4],
    [0, 4, 3],
    [5, 4, 1],
    [5, 3, 4]
  ].map((face) => face.map((i) => octa[i]));

  // The corners of the octants are cut where their edges bend in the
  // projection (points T, D and F of cahillKeyesRaw): 17° from the poles; from
  // the other vertices, 15° along the meridians, and 45° × AB / (GF + AB) along
  // the equator.
  const t = tan(30 * radians), x = 0.094 / (1 - t), ab = sqrt(2) * t * x, gf = t - x / cos(30 * radians);
  const equator = 45 * ab / (gf + ab);

  // The point on the edge from vertex a to vertex b (orthogonal unit vectors)
  // where the corner at a is cut.
  function cut(a, b) {
    const theta = (abs(a[2]) > 0.5 ? 17 : abs(b[2]) > 0.5 ? 15 : equator) * radians;
    const c = cos(theta), s = sin(theta);
    return sphericalDegrees([a[0] * c + b[0] * s, a[1] * c + b[1] * s, a[2] * c + b[2] * s]);
  }

  const ck = octahedron.map((face) => {
    const xyz = face.map(cartesianDegrees),
      n = xyz.length,
      hexagon = [];
    let a = xyz[n - 1];
    let b;
    for (let i = 0; i < n; ++i) {
      b = xyz[i];
      hexagon.push(cut(a, b), cut(b, a));
      a = b;
    }
    return hexagon;
  });

  const cornerNormals = [];

  const parents = [-1, 3, 0, 2, 0, 1, 4, 5];

  ck.forEach((hexagon, j) => {
    const face = octahedron[j],
      n = face.length,
      normals = (cornerNormals[j] = []);
    for (let i = 0; i < n; ++i) {
      ck.push([
        face[i],
        hexagon[(i * 2 + 2) % (2 * n)],
        hexagon[(i * 2 + 1) % (2 * n)]
      ]);
      parents.push(j);
      normals.push(
        cartesianCross(
          cartesianDegrees(hexagon[(i * 2 + 2) % (2 * n)]),
          cartesianDegrees(hexagon[(i * 2 + 1) % (2 * n)])
        )
      );
    }
  });

  const faces = ck.map((face) => ({project: faceProjection(face), face}));

  parents.forEach((d, i) => {
    const parent = faces[d];
    parent && (parent.children || (parent.children = [])).push(faces[i]);
  });
  return polyhedral(faces[0], face, 0, true)
    .scale(0.023975)
    .rotate([20, 0])
    .center([0,-17]);

  function face(lambda, phi) {
    const p = cartesian([lambda, phi]);

    const hexagon =
      lambda < -pi / 2
        ? phi < 0 ? 6 : 4
        : lambda < 0
          ? phi < 0 ? 2 : 0
          : lambda < pi / 2 ? (phi < 0 ? 3 : 1) : phi < 0 ? 7 : 5;

    const n = cornerNormals[hexagon];

    return faces[
      cartesianDot(n[0], p) < 0
        ? 8 + 3 * hexagon
        : cartesianDot(n[1], p) < 0
          ? 8 + 3 * hexagon + 1
          : cartesianDot(n[2], p) < 0 ? 8 + 3 * hexagon + 2 : hexagon
    ];
  }
}

// all names of reference points, A, B, D, ... , G, P75
// or zones, A-L, are detailed fully in Gene Keyes'
// web site http://www.genekeyes.com/CKOG-OOo/7-CKOG-illus-&-coastline.html

export function cahillKeyesRaw(mg) { // mg: the magic scaling length
  const k = sqrt(3),
    sin60 = k / 2,
    lengthMA = 940 / 10000 * mg,
    lengthParallel0to73At0 = mg / 100,
    lengthParallel75to90At0 = (mg - lengthMA - lengthParallel0to73At0 * 75) / (90 - 75),
    pointM = [0, 0],
    pointG = [mg, 0],
    pointN = [mg, mg * tan(30 * radians)],
    pointA = [lengthMA, 0],
    pointB = lineIntersection(pointM, 30, pointA, 45),
    lengthAB = distance(pointA, pointB),
    lengthMB = distance(pointM, pointB),
    pointD = interpolate(lengthMB, distance(pointM, pointN), pointN, pointM),
    pointF = [mg, distance(pointN, pointG) - lengthMB],
    pointE = [
      pointN[0] - lengthMA * sin(30 * radians),
      pointN[1] - lengthMA * cos(30 * radians)
    ],
    lengthGF = distance(pointG, pointF),
    deltaMEq = (lengthGF + lengthAB) / 45, // GFE; lengthAB = lengthFE
    lengthAP75 = (90 - 75) * lengthParallel75to90At0,
    lengthAP73 = mg - lengthMA - lengthParallel0to73At0 * 73,
    pointT = lineIntersection(fromA(lengthAP73, 30), -60, pointB, 30);

  //**** helper functions ****//

  // distance between two 2D coordinates
  function distance(p1, p2) {
    return hypot(p1[0] - p2[0], p1[1] - p2[1]);
  }

  // return 2D point at position length/totallength of the line
  // defined by two 2D points, start and end.
  function interpolate(length, totalLength, start, end) {
    return [
      start[0] + (end[0] - start[0]) * length / totalLength,
      start[1] + (end[1] - start[1]) * length / totalLength
    ];
  }

  // return the 2D point intersection between two lines defined
  // by one 2D point and a slope (in degrees) each.
  function lineIntersection(point1, slope1, point2, slope2) {
    const m1 = tan(slope1 * radians);
    const m2 = tan(slope2 * radians);
    const x = (m1 * point1[0] - m2 * point2[0] - point1[1] + point2[1]) / (m1 - m2);
    return [x, m1 * (x - point1[0]) + point1[1]];
  }

  // return the 2D point intercepting the circle C (center pointC, radius
  // radius) and the segment from p1 to p2, if any. Equations from Paul Bourke’s
  // “Intersection of a Line and a Sphere (or circle)/Line Segment” at
  // http://paulbourke.net/geometry/circlesphere/
  function circleLineIntersection(p1, p2) {
    const x1 = p1[0],
      y1 = p1[1],
      x2 = p2[0],
      y2 = p2[1],
      xc = pointC[0],
      yc = pointC[1],
      a = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1),
      b = 2 * ((x2 - x1) * (x1 - xc) + (y2 - y1) * (y1 - yc)),
      c = xc * xc + yc * yc + x1 * x1 + y1 * y1 - 2 * (xc * x1 + yc * y1) - radius * radius,
      d = b * b - 4 * a * c;
    if (a === 0 || d < 0) return;
    for (const u of [(-b + sqrt(d)) / (2 * a), (-b - sqrt(d)) / (2 * a)]) {
      if (0 <= u && u <= 1) return [x1 + u * (x2 - x1), y1 + u * (y2 - y1)];
    }
  }

  // the point at distance l from A, in the direction of meridian m
  function fromA(l, m) {
    return [lengthMA + l * cos(m * radians), l * sin(m * radians)];
  }

  function equator(m) {
    const l = deltaMEq * m;
    return (l <= lengthGF)
      ? [mg, l]
      : interpolate(l - lengthGF, lengthAB, pointF, pointE);
  }

  // Keeps the last result: for each point, the joints and lengths below are
  // needed several times for the same meridian.
  function memo(f) {
    let m0, value;
    return (m) => (m === m0 ? value : (value = f((m0 = m))));
  }

  const jointE = memo(equator);

  const jointT = memo((m) => lineIntersection(pointM, 2 * m / 3, jointE(m), m / 3));

  const jointF = memo((m) => lineIntersection(pointA, m, pointM, 2 * m / 3));

  const lengthTorridSegment = memo((m) => distance(jointE(m), jointT(m)));

  const lengthMiddleSegment = memo((m) => distance(jointT(m), jointF(m)));

  // the point of parallel 73, and its distance from F (negative if beyond F)
  const parallel73 = memo((m) => {
    const jF = jointF(m);
    let p73 = m <= 30 ? fromA(lengthAP73, m) : lineIntersection(pointT, -60, jF, m),
      lF = distance(jF, p73);
    if (m > 44) {
      const xy = lineIntersection(pointT, -60, jF, 2 / 3 * m);
      if (xy[0] > p73[0]) {
        p73 = xy;
        lF = -distance(jF, p73);
      }
    }
    return [p73, lF];
  });

  // C, the center of the circle through D and the point of parallel 15 on
  // meridian 29
  const [, lF29] = parallel73(29),
    lT29 = lengthTorridSegment(29),
    lM29 = lengthMiddleSegment(29),
    pointV = interpolate(15 * (lT29 + lM29 + lF29) / 73 - lT29, lM29, jointT(29), jointF(29)),
    yC = (pointV[0] * pointV[0] +
      pointV[1] * pointV[1] -
      pointD[0] * pointD[0] -
      pointD[1] * pointD[1]) /
      (2 * (k * pointV[0] + pointV[1] - k * pointD[0] - pointD[1])),
    pointC = [k * yC, yC],
    radius = distance(pointC, pointD);

  // convert half-octant meridian,parallel to x,y coordinates.
  // arguments are meridian, parallel
  function mp2xy(m, p) {
    // zones (a) and (c)
    if (p >= 75) return fromA(lengthParallel75to90At0 * (90 - p), m);
    // zone (b)
    if (m === 0) return [mg - p * lengthParallel0to73At0, 0];
    // zone (d)
    if (p === 0) return equator(m);
    // zone (e)
    if (p >= 73 && m <= 30) return fromA(lengthAP75 + (75 - p) * lengthParallel0to73At0, m);
    // zones (f), (g) and (h)
    if (m === 45) {
      if (p <= 15) return interpolate(p, 15, pointE, pointD);
      if (p <= 73) return interpolate(p - 15, 58, pointD, pointT);
      const p75 = fromA(lengthAP75, 45),
        lF = distance(pointT, pointB),
        lF75 = distance(pointB, p75),
        l = (75 - p) * (lF75 + lF) / 2;
      return (l <= lF75)
        ? interpolate(l, lF75, p75, pointB)
        : interpolate(l - lF75, lF, pointB, parallel73(m)[0]);
    }
    const [p73, lF] = parallel73(m),
      lT = lengthTorridSegment(m),
      lM = lengthMiddleSegment(m);
    let l;
    // zone (i)
    if (m <= 29) {
      l = p * (lT + lM + lF) / 73;
      return (l <= lT)
        ? interpolate(l, lT, jointE(m), jointT(m))
        : (l <= lT + lM)
          ? interpolate(l - lT, lM, jointT(m), jointF(m))
          : interpolate(l - lT - lM, lF, jointF(m), p73);
    }
    // supple zones (j), (k) and (l)
    if (p >= 73) {
      const p75 = fromA(lengthAP75, m),
        lF75 = distance(jointF(m), p75);
      l = (75 - p) * (lF75 - lF) / 2;
      return (l <= lF75)
        ? interpolate(l, lF75, p75, jointF(m))
        : interpolate(l - lF75, -lF, jointF(m), p73);
    }
    // the distance to parallel 15: on the middle segment, or else on the
    // torrid segment (or from M if there is no intersection, which should not
    // happen)
    const p15 = circleLineIntersection(jointT(m), jointF(m)),
      l15 = p15
        ? lT + distance(jointT(m), p15)
        : lT - distance(jointT(m), circleLineIntersection(jointE(m), jointT(m)) || pointM);
    // zone (k)
    if (p <= 15) {
      l = p * l15 / 15;
      return (l <= lT)
        // point is in torrid segment
        ? interpolate(l, lT, jointE(m), jointT(m))
        // point is in middle segment
        : interpolate(l - lT, lM, jointT(m), jointF(m));
    }
    // zone (l)
    l = l15 + (p - 15) * (lT + lM + lF - l15) / 58;
    return (l <= lT)
      // on torrid segment
      ? interpolate(l, lT, jointE(m), jointT(m))
      : (l <= lT + lM)
        // on middle segment
        ? interpolate(l - lT, lM, jointT(m), jointF(m))
        // on frigid segment
        : interpolate(l - lT - lM, lF, jointF(m), p73);
  }

  // general CK map projection
  function forward(lambda, phi) {
    // lambda, phi are in radians.
    if (!(abs(lambda) <= pi && abs(phi) <= pi / 2)) return [NaN, NaN];
    const lon = lambda * degrees,
      lat = phi * degrees,
      m = (lon + 720) % 90 - 45, // meridian in the half-octant, signed
      octant = (lon + 180) / 90 + 1 | 0, // integer part: 1 to 4 from the west; 5 (at 180°) is 1
      // rotate counterclockwise [original CKOG uses clockwise rotation] by
      // -120° (odd octants) or -60° (even octants)
      cosAngle = octant % 2 ? -0.5 : 0.5,
      sinAngle = -sin60;
    let [x, y] = mp2xy(abs(m), abs(lat));
    y = sign(m) * y;
    if (lat < 0) x = 2 * mg - x; // the southern octants are mirrored
    const x1 = x * cosAngle - y * sinAngle;
    // move to the octant: 1 and 2 to the west, 3 and 4 to the east
    return [octant === 3 || octant === 4 ? x1 + mg : x1 - mg, x * sinAngle + y * cosAngle];
  }

  const solver = solve2d(forward);
  forward.invert = function(x, y, lambda = 0, phi = 0) {
    const p = solver(x, y, lambda, phi);
    const q = forward(p[0], p[1]);
    // reject a solution that did not converge
    return hypot(q[0] - x, q[1] - y) < epsilon * mg ? p : [NaN, NaN];
  };

  return forward;
}

// Newton’s method starts from the face’s centroid
function cahillKeyesProjection(face) {
  const raw = cahillKeyesRaw(10000);
  const [lambda0, phi0] = centroid({type: "MultiPoint", coordinates: face});
  const forward = (lambda, phi) => raw(lambda, phi);
  forward.invert = (x, y) => raw.invert(x, y, lambda0 * radians, phi0 * radians);
  return projection(forward);
}
