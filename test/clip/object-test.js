import {assert, it} from "vitest";
import {geoArea, geoCircle, geoClipAntimeridian, geoClipCircle, geoContains} from "d3-geo";
import {geoClip, geoClipPolygon} from "d3-geo-polygon";

const circle = (center, radius) => geoCircle().center(center).radius(radius)();
const europe = geoClipPolygon(circle([10, 50], 20));

it("geoClip clips points and lines", () => {
  assert.strictEqual(geoClip({type: "Point", coordinates: [100, 50]}, europe), null);
  assert.deepStrictEqual(geoClip({type: "MultiPoint", coordinates: [[0, 0], [100, 50]]}, geoClipPolygon(circle([0, 0], 20))), {type: "Point", coordinates: [0, 0]});
  const line = geoClip({type: "LineString", coordinates: [[-60, 0], [60, 0]]}, geoClipCircle(Math.PI / 6));
  assert.strictEqual(line.type, "LineString");
  assert.closeTo(line.coordinates[0][0], -30, 1e-9);
  assert.closeTo(line.coordinates.at(-1)[0], 30, 1e-9);
  assert.strictEqual(geoClip({type: "LineString", coordinates: [[170, 0], [-170, 0]]}, geoClipAntimeridian).type, "MultiLineString");
});

it("geoClip keeps the properties of features", () => {
  const inside = {type: "Feature", id: 1, properties: {name: "a"}, geometry: circle([10, 50], 5)};
  const outside = {type: "Feature", id: 2, properties: {name: "b"}, geometry: circle([100, 0], 5)};
  const {type, features} = geoClip({type: "FeatureCollection", features: [inside, outside]}, europe);
  assert.strictEqual(type, "FeatureCollection");
  assert.deepStrictEqual(features.map((d) => [d.id, d.properties.name, d.geometry && d.geometry.type]), [[1, "a", "Polygon"], [2, "b", null]]);
});

it("geoClip keeps the holes in their polygon", () => {
  const [exterior] = circle([10, 50], 10).coordinates, [hole] = circle([10, 50], 5).coordinates;
  const ring = {type: "Polygon", coordinates: [exterior, hole.slice().reverse()]};
  const whole = geoClip(ring, europe);
  assert.strictEqual(whole.type, "Polygon");
  assert.strictEqual(whole.coordinates.length, 2);
  assert.closeTo(geoArea(whole), geoArea(ring), 1e-9);
});

it("geoClip makes several polygons of a polygon that is cut into several parts", () => {
  // a band around the equator, cut by a band along the meridians 0° and 180°
  const band = (center) => ({type: "Polygon", coordinates: [circle(center, 100).coordinates[0], circle(center, 80).coordinates[0].slice().reverse()]});
  const parts = geoClip(band([0, 90]), geoClipPolygon(band([90, 0])));
  assert.strictEqual(parts.type, "MultiPolygon");
  assert.deepStrictEqual(parts.coordinates.map((d) => d.length), [1, 1]);
  assert.isTrue(geoContains(parts, [0, 0]) && geoContains(parts, [180, 0]));
  assert.isFalse(geoContains(parts, [90, 0]) || geoContains(parts, [0, 45]));
});

it("geoClip clips the sphere", () => {
  const cap = circle([0, 90], 30);
  assert.closeTo(geoArea(geoClip({type: "Sphere"}, geoClipPolygon(cap))), geoArea(cap), 1e-9);
});
