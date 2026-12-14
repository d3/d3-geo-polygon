/*
 * Buckminster Fuller’s AirOcean arrangement of the icosahedron
 *
 * Implemented for D3.js by Jason Davies (2013),
 * Enrico Spinielli (2017) and Philippe Rivière (2017, 2018)
 *
 */
import { epsilon, min } from "./math.js";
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
  const polyhedron = icosahedron.map((face) => face.slice());

  // add centroid
  polyhedron.forEach((face) => (face.centroid = centroid({ type: "MultiPoint", coordinates: face })));

  // split the relevant faces:
  // * face[15] in the centroid: this will become face[15], face[20] and face[21]
  // * face[14] in the middle of the side: this will become face[14] and face[22]
  (function() {
    let face, tmp, mid, centroid;

    // Split face[15] in 3 faces at centroid.
    face = polyhedron[15];
    centroid = face.centroid;
    tmp = face.slice();
    face[0] = centroid; // (new) face[15]

    face = [tmp[0], centroid, tmp[2]];
    face.centroid = centroid;
    polyhedron.push(face); // face[20]

    face = [tmp[0], tmp[1], centroid];
    face.centroid = centroid;
    polyhedron.push(face); // face[21]

    // Split face 14 at the edge.
    face = polyhedron[14];
    centroid = face.centroid;
    tmp = face.slice();

    // compute planar midpoint
    const proj = gnomonic()
      .scale(1)
      .translate([0, 0])
      .rotate([-centroid[0], -centroid[1]]);
    const a = proj(face[1]),
      b = proj(face[2]);
    mid = proj.invert([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    face[1] = mid; // (new) face[14]

    // build the new half face
    face = [tmp[0], tmp[1], mid];
    face.centroid = centroid; // use original face[14] centroid
    polyhedron.push(face); // face[22]

    // cut face 19 to connect to 22
    face = polyhedron[19];
    centroid = face.centroid;
    tmp = face.slice();
    face[1] = mid;

    // build the new half face
    face = [mid, tmp[0], tmp[1]];
    face.centroid = centroid;
    polyhedron.push(face); // face[23]
  })();

  const airocean = function(faceProjection) {
    faceProjection =
      faceProjection ||
      // for half-triangles this is definitely not centroid({type: "MultiPoint", coordinates: face});
      ((face) => gnomonic()
          .scale(1)
          .translate([0, 0])
          .rotate([-face.centroid[0], -face.centroid[1]]));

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

    // Polyhedral projection
    const proj = polyhedral(
      faces[0], // the root face
      face // a function that returns a face given coords
    );

    proj.faces = faces;
    return proj;
  };

  return airocean(faceProjection);
}

export default function () {
  const p = airoceanRaw((face) => {
    const c = face.centroid;

    face.direction =
      Math.abs(c[1] - 52.62) < 1 || Math.abs(c[1] + 10.81) < 1 ? 0 : 60;
    return projection(grayFullerRaw())
      .scale(1)
      .translate([0, 0])
      .rotate([-c[0], -c[1], face.direction || 0]);
  });

  return p
    .rotate([-83.65929, 25.44458, -87.45184])
    .angle(-60)
    .scale(45.4631)
    .center([126, 0]);
}
