import {geoCentroid as centroid, geoProjection as projection} from "d3-geo";
import {abs, asin, epsilon, sin, sqrt, sqrtPi} from "./math.js";
import octahedral from "./polyhedral/octahedron.js";

// code duplicated from d3-geo-projection
export function collignonRaw(lambda, phi) {
  const alpha = sqrt(1 - sin(phi));
  return [(2 / sqrtPi) * lambda * alpha, sqrtPi * (1 - alpha)];
}

collignonRaw.invert = function(x, y) {
  const alpha = 1 - y / sqrtPi;
  // outside of the projection’s domain (|lambda| > pi)
  if (abs(x) > 2 * sqrtPi * alpha + epsilon) return [NaN, NaN];
  return [alpha > 0 ? x * sqrtPi / alpha / 2 : 0, asin(1 - alpha ** 2)];
};


const kx = 2 / sqrt(3);

function collignonK(a, b) {
  const p = collignonRaw(a, b);
  return [p[0] * kx, p[1]];
}

collignonK.invert = (x,y) => collignonRaw.invert(x / kx, y);

export default function(faceProjection = (face) => {
  const c = centroid({type: "MultiPoint", coordinates: face});
  return projection(collignonK).translate([0, 0]).scale(1).rotate(c[1] > 0 ? [-c[0], 0] : [180 - c[0], 180]);
}) {
  return octahedral(faceProjection)
    .angle(-30)
    .scale(121.906)
    .center([0, 48.5904]);
}
