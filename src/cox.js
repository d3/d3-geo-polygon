import { geoProjection as projection, geoStream } from "d3-geo";
import { greatest } from "d3-array";
import { abs, asin, degrees, epsilon, epsilon2, sqrt } from "./math.js";
import { lagrangeRaw } from "./lagrange.js";
import { complexAdd, complexMul, complexNorm2, complexPow, complexSub } from "./complex.js";

// w1 = gamma(1/n) * gamma(1 - 2/n) / n / gamma(1 - 1/n)
// https://blocks.roadtolarissa.com/Fil/852557838117687bbd985e4b38ff77d4
const w = [-1 / 2, sqrt(3) / 2],
  rotations = [0, 1, 2].map((i) => complexPow(w, [i, 0])), // the cube roots of unity
  w1 = [1.7666387502854533, 0],
  m = 0.3 * 0.3;

// McIlroy formula 5 p6 and table for F3 page 16
const F0 = [
  1.44224957030741,
  0.240374928384568,
  0.0686785509670194,
  0.0178055502507087,
  0.00228276285265497,
  -1.48379585422573e-3,
  -1.64287728109203e-3,
  -1.02583417082273e-3,
  -4.83607537673571e-4,
  -1.67030822094781e-4,
  -2.45024395166263e-5,
  2.14092375450951e-5,
  2.55897270486771e-5,
  1.73086854400834e-5,
  8.72756299984649e-6,
  3.18304486798473e-6,
  4.79323894565283e-7,
  -4.58968389565456e-7,
  -5.62970586787826e-7,
  -3.92135372833465e-7
];

// https://www.wolframalpha.com/input/?i=(-2%2F3+choose+k)++*+(-1)%5Ek++%2F+(k%2B1)+with+k%3D0,1,2,3,4
const H0 = [1, 1 / 3, 5 / 27, 10 / 81, 22 / 243]; //…

// Approximate \int _0 ^sm(z)  dt / (1 - t^3)^(2/3)
// sm maps a triangle to a disc, sm^-1 does the opposite
function sm_1(z) {
  // rotate to have s ~= 1
  const rot = greatest(rotations, (r) => complexMul(z, r)[0]);

  let y = complexMul(rot, z);
  y = [1 - y[0], -y[1]];

  let F = [0, 0];
  for (let i = F0.length; i--; ) F = complexAdd([F0[i], 0], complexMul(F, y));

  let k = complexMul(
    complexAdd(w1, complexMul([-F[0], -F[1]], complexPow(y, 1 - 2 / 3))),
    complexMul(rot, rot)
  );

  // when we are close to [0,0] we switch to another approximation (H0):
  // the difference is _very_ tiny but necessary
  // if we want projection(0,0) === [0,0]
  const n = complexNorm2(z);
  if (n < m) {
    const z3 = complexPow(z, [3, 0]);
    let h = [0, 0];
    for (let i = H0.length; i--; ) h = complexAdd([H0[i], 0], complexMul(h, z3));
    h = complexMul(h, z);
    k = complexAdd(complexMul(k, [n / m, 0]), complexMul(h, [1 - n / m, 0]));
  }

  return k;
}

const lagrange1_2 = lagrangeRaw ? lagrangeRaw(0.5) : null;
export function coxRaw(lambda, phi) {
  const s = lagrange1_2(lambda, phi);
  const t = sm_1([s[1] / 2, s[0] / 2]);
  return [t[1], t[0]];
}

// sm maps the triangle to the disc: solve sm_1(s) = z by Newton’s method; the
// derivative of sm_1 is 1 / (1 - s^3)^(2/3). Start from the leading term near
// the closest corner: z ≈ (w1 - F0[0] y^(1/3)) rot², with y = 1 - rot s.
function sm(z) {
  const rot = greatest(rotations, (r) => complexMul(z, r)[0]);
  const c = complexMul(complexSub(w1, complexMul(z, rot)), [1 / F0[0], 0]);
  let s = complexMul(complexSub([1, 0], complexMul(complexMul(c, c), c)), complexMul(rot, rot)), e;
  for (let i = 0; i < 30 && complexNorm2(s) < 4; ++i) { // stop if it diverges
    e = complexSub(sm_1(s), z);
    if (abs(e[0]) < epsilon2 && abs(e[1]) < epsilon2) return s;
    const s3 = complexMul(complexMul(s, s), s);
    s = complexSub(s, complexMul(e, complexPow([1 - s3[0], -s3[1]], [2 / 3, 0])));
  }
  // where sm_1 switches corners, it jumps by up to 1e-7
  if (e && abs(e[0]) < epsilon && abs(e[1]) < epsilon) return s;
}

// a point outside the triangle comes from outside the disc, or from nowhere
coxRaw.invert = function (x, y) {
  const s = sm([y, x]);
  return s && complexNorm2(s) <= 1 + epsilon ? lagrange1_2.invert(2 * s[1], 2 * s[0]) : null;
};

// the Sphere should go *exactly* to the vertices of the triangles
// because they are singular points
function sphere() {
  const c = 2 * asin(1 / sqrt(5)) * degrees;
  return {
    type: "Polygon",
    coordinates: [
      [[0, 90], [-180, -c + epsilon], [0, -90], [180, -c + epsilon], [0, 90]]
    ]
  };
}

export default function() {
  const p = projection(coxRaw);

  const stream_ = p.stream;
  p.stream = function(stream) {
    const rotate = p.rotate(),
      rotateStream = stream_(stream),
      sphereStream = (p.rotate([0, 0]), stream_(stream));
    p.rotate(rotate);
    rotateStream.sphere = function() {
      geoStream(sphere(), sphereStream);
    };
    return rotateStream;
  };

  return p
    .scale(188.305)
    .translate([480, 333.167]);
}
