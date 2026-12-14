/*
 * Buckminster Fuller’s AirOcean arrangement of the icosahedron
 *
 * Implemented for D3.js by Jason Davies (2013),
 * Enrico Spinielli (2017) and Philippe Rivière (2017, 2018)
 *
 */
import { abs, epsilon, min } from "./math.js";
import polyhedral, {attach} from "./polyhedral/index.js";
import { default as grayFullerRaw } from "./grayfuller.js";
import {
  geoCentroid as centroid,
  geoGnomonic as gnomonic,
  geoProjection as projection
} from "d3-geo";
import icosahedron from "./polyhedral/icosahedron.js";
import { cartesian, cartesianCross, cartesianDegrees, cartesianDot, cartesianNormalize } from "./cartesian.js";

function airoceanRaw(faceProjection) {
  const withCentroid = (face, centroid) => ((face.centroid = centroid), face);
  const polyhedron = icosahedron.map((face) => withCentroid(face.slice(), centroid({ type: "MultiPoint", coordinates: face })));

  // split the relevant faces:
  // * face[15] at its centroid: this will become face[15], face[20] and face[21]
  // * face[14] in the middle of its side 1–2 (in the gnomonic projection): this
  //   will become face[14] and face[22]; and face[19], on the other side, will
  //   become face[19] and face[23]
  const [a, b, c] = polyhedron[15], o = polyhedron[15].centroid,
    f14 = polyhedron[14], f19 = polyhedron[19],
    g = gnomonic()
      .scale(1)
      .translate([0, 0])
      .rotate([-f14.centroid[0], -f14.centroid[1]]),
    p = g(f14[1]),
    q = g(f14[2]),
    mid = g.invert([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
  polyhedron.push(
    withCentroid([a, o, c], o),
    withCentroid([a, b, o], o),
    withCentroid([f14[0], f14[1], mid], f14.centroid), // use original face[14] centroid
    withCentroid([mid, f19[0], f19[1]], f19.centroid)
  );
  polyhedron[15][0] = o;
  f14[1] = f19[1] = mid;

  const faces = polyhedron.map((face, i) => {
    // the edges’ normals, pointing towards the triangle’s opposite vertex
    const v = face.map(cartesianDegrees);
    const normals = v.map((a, j) => {
      const n = cartesianNormalize(cartesianCross(a, v[(j + 1) % 3]));
      return cartesianDot(n, v[(j + 2) % 3]) < 0 ? n.map((x) => -x) : n;
    });
    // the distance (sine) to the face’s nearest edge; negative outside
    const inside = (p) => min(cartesianDot(normals[0], p), cartesianDot(normals[1], p), cartesianDot(normals[2], p));
    return {
      face: face,
      site: face.centroid,
      id: i,
      inside,
      contains: (lambda, phi) => inside(cartesian([lambda, phi])) >= 0,
      project: faceProjection(face)
    };
  });

  // Connect each face to a parent face.
  const parents = [
    // N
    -1, // 0
    0, // 1
    1, // 2
    11, // 3
    13, // 4

    // Eq
    6, // 5
    7, // 6
    1, // 7
    7, // 8
    8, // 9

    9, // 10
    10, // 11
    11, // 12
    12, // 13
    13, // 14

    // S
    6, // 15
    8, // 16
    10, // 17
    17, // 18
    21, // 19
    16, // 20
    15, // 21
    19, // 22
    19 // 23
  ];

  attach(faces, parents);

  // the face that contains the point, or is the nearest
  let last = faces[0];
  function face(lambda, phi) {
    const p = cartesian([lambda, phi]);
    // a point well inside the last face found is outside all the others
    if (last.inside(p) > epsilon) return last;
    let max = -Infinity, nearest; // undefined if p is NaN
    for (const face of faces) {
      const d = face.inside(p);
      if (d > max) max = d, nearest = face;
    }
    if (nearest) last = nearest;
    return nearest;
  }

  // Polyhedral projection: the root face, and a function that returns a face
  // given coords
  return Object.assign(polyhedral(faces[0], face), {faces});
}

export default function () {
  const p = airoceanRaw((face) => {
    const c = face.centroid;

    face.direction =
      abs(c[1] - 52.62) < 1 || abs(c[1] + 10.81) < 1 ? 0 : 60;
    return projection(grayFullerRaw())
      .scale(1)
      .translate([0, 0])
      .rotate([-c[0], -c[1], face.direction]);
  });

  return p
    .rotate([-83.65929, 25.44458, -87.45184])
    .angle(-60)
    .scale(45.4631)
    .center([126, 0]);
}
