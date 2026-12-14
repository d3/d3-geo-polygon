import {atan, degrees} from "../math.js";

// construction inspired by
// https://en.wikipedia.org/wiki/Regular_icosahedron#Spherical_coordinates
const theta = atan(0.5) * degrees;
const vertices = [[0, 90], [0, -90]].concat(
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [(i * 36 + 180) % 360 - 180, i & 1 ? theta : -theta])
);

// the faces of the icosahedron
export default [
  [0, 3, 11],
  [0, 5, 3],
  [0, 7, 5],
  [0, 9, 7],
  [0, 11, 9], // North
  [2, 11, 3],
  [3, 4, 2],
  [4, 3, 5],
  [5, 6, 4],
  [6, 5, 7],
  [7, 8, 6],
  [8, 7, 9],
  [9, 10, 8],
  [10, 9, 11],
  [11, 2, 10], // Equator
  [1, 2, 4],
  [1, 4, 6],
  [1, 6, 8],
  [1, 8, 10],
  [1, 10, 2] // South
].map((face) => face.map((i) => vertices[i]));
