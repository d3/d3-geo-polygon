import assert from "node:assert";
import {it} from "vitest";
import {geoArea, geoCircle, geoPath} from "d3-geo";
import {geoCubic, geoDodecahedral, geoIcosahedral, geoIsea, geoSnyderEqualArea} from "../src/index.js";

// the largest ratio between the map areas of small circles of the same size
function areaSpread(projection) {
  const path = geoPath(projection.precision(0.1));
  const ratios = [];
  for (let y = -75; y <= 75; y += 25) {
    for (let x = -165; x <= 165; x += 30) {
      const circle = geoCircle().center([x, y]).radius(1)();
      ratios.push(path.area(circle) / geoArea(circle));
    }
  }
  return Math.max(...ratios) / Math.min(...ratios);
}

it("geoSnyderEqualArea is equal-area", function () {
  assert(areaSpread(geoIsea()) < 1.001);
  assert(areaSpread(geoCubic().faceProjection(geoSnyderEqualArea)) < 1.001);
  assert(areaSpread(geoDodecahedral().faceProjection(geoSnyderEqualArea)) < 1.001);
  assert(areaSpread(geoIcosahedral()) > 1.5); // gnomonic faces
});
