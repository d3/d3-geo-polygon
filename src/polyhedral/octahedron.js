import {cartesian, cartesianCross, cartesianDegrees, cartesianDot, sphericalDegrees} from "../cartesian.js";
import {pi} from "../math.js";
import polyhedral, {attach} from "./index.js";

const vertices = [
  [0, 90],
  [-90, 0], [0, 0], [90, 0], [180, 0],
  [0, -90]
];

const octahedron = [
  [0, 2, 1],
  [0, 3, 2],
  [5, 1, 2],
  [5, 2, 3],
  [0, 1, 4],
  [0, 4, 3],
  [5, 4, 1],
  [5, 3, 4]
].map((face) => face.map((i) => vertices[i]));

// The face of the octahedron that contains a point (in radians).
function octant(lambda, phi) {
  return lambda < -pi / 2 ? phi < 0 ? 6 : 4
    : lambda < 0 ? phi < 0 ? 2 : 0
    : lambda < pi / 2 ? phi < 0 ? 3 : 1
    : phi < 0 ? 7 : 5;
}

// A polyhedral projection on the faces of the octahedron, attached by parents.
// With cut, the corners of the faces are cut off and attached to their face:
// cut(a, b) returns the weights [wa, wb] of the point where the corner at
// vertex a is cut on the edge to vertex b (a and b are unit vectors). The faces
// are then the 8 hexagons, followed by the 3 corners of each hexagon.
export default function(faceProjection, parents = [-1, 0, 0, 1, 0, 1, 4, 5], cut) {
  let polygons = octahedron, face = (lambda, phi) => faces[octant(lambda, phi)];
  if (cut) {
    const point = (a, b) => {
      const [wa, wb] = cut(a, b);
      return sphericalDegrees([a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb]);
    };
    polygons = octahedron.map((face) => {
      const xyz = face.map(cartesianDegrees);
      return xyz.flatMap((b, i) => {
        const a = xyz[(i + 2) % 3];
        return [point(a, b), point(b, a)];
      });
    });
    // the normals of the corners’ cuts, pointing to the corners
    const normals = polygons.map((hexagon, j) => octahedron[j].map((vertex, i) => {
      const b = hexagon[(i * 2 + 2) % 6], c = hexagon[(i * 2 + 1) % 6];
      polygons.push([vertex, b, c]);
      parents.push(j);
      return cartesianCross(cartesianDegrees(b), cartesianDegrees(c));
    }));
    face = (lambda, phi) => {
      const p = cartesian([lambda, phi]), hexagon = octant(lambda, phi), n = normals[hexagon];
      for (let i = 0; i < 3; ++i) if (cartesianDot(n[i], p) < 0) return faces[8 + 3 * hexagon + i];
      return faces[hexagon];
    };
  }
  const faces = polygons.map((face) => ({face, project: faceProjection(face)}));
  attach(faces, parents);
  return polyhedral(faces[0], face);
}
