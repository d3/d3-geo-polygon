/*
 * Icosahedral Snyder Equal Area (ISEA)
 *
 * Snyder’s equal-area projection on the faces of the icosahedron, in the
 * orientation of the ISEA discrete global grids: one corner at 58.2825°N
 * 11.25°E, and a neighbouring corner due north of it, so that the North Pole is
 * at the middle of an edge and the solid is symmetric about the equator.
 *
 * Implemented for D3.js by Torben Jansen (2026),
 * https://observablehq.com/@toja/equal-area-polyhedral-globes
 */
import {atan, degrees} from "./math.js";
import icosahedral from "./icosahedral.js";
import snyderEqualArea from "./snyderEqualArea.js";

export default function() {
  return icosahedral()
    .faceProjection(snyderEqualArea)
    .rotate([-11.25, atan(2) / 2 * degrees]); // half the arc between two corners
}
