import {geoCentroid as centroid, geoGnomonic as gnomonic} from "d3-geo";
import octahedral from "./polyhedral/octahedron.js";

export default function(faceProjection = ((face) => {
  const c = centroid({type: "MultiPoint", coordinates: face});
  return gnomonic().scale(1).translate([0, 0]).rotate([-c[0], -c[1]]);
})) {
  return octahedral(faceProjection)
    .angle(-30)
    .scale(101.858)
    .center([0, 45]);
}
