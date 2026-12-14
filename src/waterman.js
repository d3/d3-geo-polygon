import {geoCentroid as centroid, geoGnomonic as gnomonic} from "d3-geo";
import octahedral from "./polyhedral/octahedron.js";

export default function(faceProjection = ((face) => {
  const c = face.length === 6 ? centroid({type: "MultiPoint", coordinates: face}) : face[0];
  return gnomonic().scale(1).translate([0, 0]).rotate([-c[0], -c[1]]);
})) {
  // the corners are cut in the direction of 3a + b, whose length is √10
  return octahedral(faceProjection, undefined, () => [0.9486832980505138, 0.31622776601683794])
    .angle(-30)
    .scale(110.625)
    .center([0, 45]);
}
