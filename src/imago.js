/*
 * Imago projection, by Justin Kunimune
 *
 * Inspired by Hajime Narukawa’s AuthaGraph
 *
 */
import {
  abs,
  acos,
  asin,
  atan,
  atan2,
  cos,
  degrees,
  epsilon,
  floor,
  halfPi,
  hypot,
  pi,
  pow,
  sign,
  sin,
  sqrt,
  tan,
} from "./math.js";
import { geoProjectionMutator as projectionMutator } from "d3-geo";
import clipPolygon from "./clip/polygon.js";
import { solve } from "./newton.js";

const ASIN_ONE_THD = asin(1 / 3),
  sqrt2 = sqrt(2),
  sqrt3 = sqrt(3),
  sqrt12 = sqrt(12),
  // the faces of the tetrahedron, wide, cut at a vertex: the latitude,
  // longitude and rotation of their poles; their rotation and center in the
  // plane
  centrums = [
    [halfPi, 0, 0, -halfPi, 0, sqrt3],
    [-ASIN_ONE_THD, 0, pi, halfPi, 0, -sqrt3],
    [-ASIN_ONE_THD, (2 * pi) / 3, pi, (5 * pi) / 6, 3, 0],
    [-ASIN_ONE_THD, (-2 * pi) / 3, pi, pi / 6, -3, 0],
  ],
  // the tetrahedron, wide, cut at a vertex: its symmetries on the sphere and in
  // the plane, and its size in the plane
  sphereSym = 3,
  planarSym = 6,
  width = 6,
  height = 2 * sqrt3;

export function imagoRaw(k) {
  function faceProject(lon, lat) {
    const tht = atan(((lon - asin(sin(lon) / sqrt3)) / pi) * sqrt12),
      p = (halfPi - lat) / atan(sqrt2 / cos(lon));

    return [(pow(p, k) * sqrt3) / cos(tht), tht];
  }

  function faceInverse(r, th) {
    const l = solve(
        (l) => atan(((l - asin(sin(l) / sqrt3)) / pi) * sqrt12),
        th,
        th / 2
      ),
      R = r / (sqrt3 / cos(th));
    return [halfPi - pow(R, 1 / k) * atan(sqrt2 / cos(l)), l];
  }

  // the latitude relative to a pole
  function obliquifyLat(latF, lonF, pole) {
    const lat0 = pole[0],
      lon0 = pole[1];

    return lat0 == halfPi
      ? latF
      : asin(sin(lat0) * sin(latF) + cos(lat0) * cos(latF) * cos(lon0 - lonF));
  }

  // the longitude relative to a pole, given the relative latitude lat1
  function obliquifyLon(latF, lonF, lat1, pole) {
    const lat0 = pole[0],
      lon0 = pole[1],
      tht0 = pole[2];

    let lon1;
    if (lat0 == halfPi)
      // accounts for all the 0/0 errors at the poles
      lon1 = lonF - lon0;
    else {
      lon1 =
        acos(
          (cos(lat0) * sin(latF) - sin(lat0) * cos(latF) * cos(lon0 - lonF)) /
            cos(lat1)
        ) - pi;
      if (isNaN(lon1)) {
        if (
          (cos(lon0 - lonF) >= 0 && latF < lat0) ||
          (cos(lon0 - lonF) < 0 && latF < -lat0)
        )
          lon1 = 0;
        else lon1 = -pi;
      } else if (sin(lonF - lon0) > 0)
        // it's a plus-or-minus arccos.
        lon1 = -lon1;
    }
    return lon1 - tht0;
  }

  function forward(lon, lat) {
    let latR = -Infinity, centrum;
    for (const c of centrums) {
      // iterate through the centrums to see which goes here
      const lat1 = obliquifyLat(lat, lon, c);
      if (lat1 > latR) (latR = lat1), (centrum = c);
    }
    const lonR = obliquifyLon(lat, lon, latR, centrum),
      lonR0 = floor((lonR + pi / sphereSym) / ((2 * pi) / sphereSym)) * ((2 * pi) / sphereSym),
      [r, th0] = faceProject(lonR - lonR0, latR),
      th = th0 + centrum[3] + (lonR0 * sphereSym) / planarSym,
      x0 = centrum[4],
      x = r * cos(th) + x0,
      y = r * sin(th) + centrum[5];
    // rotate the points that are out of bounds
    return abs(x) > width / 2 ? [2 * x0 - x, -y]
      : abs(y) > height / 2 ? [-x, height * sign(y) - y]
      : [x, y];
  }

  forward.invert = function(x, y) {
    if (isNaN(x) || isNaN(y)) return null;
    let r = Infinity, centrum;
    for (const c of centrums) {
      const rc = hypot(x - c[4], y - c[5]);
      if (rc < r) (r = rc), (centrum = c); // the centrum that minimises r
    }
    const [lat0, lon0, tht0, th0, x0, y0] = centrum,
      th = atan2(y - y0, x - x0) - th0,
      thBase = floor((th + pi / planarSym) / ((2 * pi) / planarSym)) * ((2 * pi) / planarSym),
      [lat1, l] = faceInverse(r, th - thBase),
      lon1 = (thBase * planarSym) / sphereSym + l + tht0,
      latf = asin(sin(lat0) * sin(lat1) - cos(lat0) * cos(lon1) * cos(lat1)),
      innerFunc = sin(lat1) / cos(lat0) / cos(latf) - tan(lat0) * tan(latf);
    return [
      lat0 == halfPi ? lon1 + lon0 // special case when lat0 = pi/2
      : abs(innerFunc) > 1 // special case when cos(lat1) -> 0
        ? (lon1 == 0 && lat1 < -lat0) || (lon1 != 0 && lat1 < lat0) ? lon0 + pi : lon0
      : sin(lon1) > 0 ? lon0 + acos(innerFunc)
      : lon0 - acos(innerFunc),
      latf
    ];
  };

  return forward;
}

export function imagoBlock() {
  let k = 0.68;
  const m = projectionMutator(imagoRaw);
  const p = m(k);

  p.k = function (_) {
    return arguments.length ? m((k = +_)) : k;
  };

  const a = -atan(1 / sqrt(2)) * degrees,
    border = [
      [-180 + epsilon, a + epsilon],
      [0, 90],
      [180 - epsilon, a + epsilon],
      [180 - epsilon, a - epsilon],
      [-180 + epsilon, a - epsilon],
      [-180 + epsilon, a + epsilon],
    ];

  return p
    .preclip(
      clipPolygon({
        type: "Polygon",
        coordinates: [border],
      })
    )
    .scale(144.04)
    .rotate([18, -12.5, 3.5])
    .center([0, 35.2644]);
}

function imagoWideRaw(k, shift) {
  const imago = imagoRaw(k);

  function forward(lon, lat) {
    const p = imago(lon, lat),
      q = [p[1], -p[0]];

    if (q[1] > 0) {
      q[0] = height - q[0];
      q[1] *= -1;
    }

    q[0] += shift;
    if (q[0] < 0) q[0] += height * 2;

    return q;
  }

  function invert(x, y) {
    x = (x - shift) / height;

    if (x > 1.5) x -= 2;

    if (x > 0.5) {
      x = 1 - x;
      y *= -1;
    }

    return imago.invert(-y, x * height);
  }

  forward.invert = invert;
  return forward;
}

export default function () {
  let k = 0.59;
  let shift = 1.16;
  const m = projectionMutator(imagoWideRaw);
  const p = m(k, shift);

  p.shift = function (_) {
    return arguments.length ? clipped(m(k, (shift = +_))) : shift;
  };
  p.k = function (_) {
    return arguments.length ? clipped(m((k = +_), shift)) : k;
  };

  function clipped(p) {
    const N = 100 + 2 * epsilon,
      border = [],
      e = 3e-3;

    const scale = p.scale(),
      center = p.center(),
      translate = p.translate(),
      rotate = p.rotate();
    p.scale(1).center([0, 90]).rotate([0, 0]).translate([shift, 0]);
    for (let i = N - epsilon; i > 0; i--) {
      border.unshift(
        p.invert([
          1.5 * height - e,
          ((width / 2) * i) / N,
        ])
      );
      border.push(
        p.invert([
          -0.5 * height + e,
          ((width / 2) * i) / N,
        ])
      );
    }
    border.push(border[0]);

    return p
      .scale(scale)
      .center(center)
      .translate(translate)
      .rotate(rotate)
      .preclip(
        clipPolygon({
          type: "Polygon",
          coordinates: [border],
        })
      );
  }

  return clipped(p)
    .rotate([18, -12.5, 3.5])
    .scale(138.42)
    .translate([480, 250])
    .center([-139.405, 40.5844]);
}
