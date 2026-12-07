import assert from "node:assert";
import {it} from "vitest";
import { geoClipPolygon } from "d3-geo-polygon";
import { geoArea, geoContains, geoEquirectangular, geoPath, geoStream, geoTransform } from "d3-geo";

it("clipPolygon clips line", () => {
  const clipPolygon = geoClipPolygon({
    type: "Polygon",
    coordinates: [
      [
        [-10, -10],
        [-10, 10],
        [10, 10],
        [10, -10],
        [-10, -10],
      ],
    ],
  });
  const projection = geoEquirectangular().clipAngle(10).preclip(clipPolygon);
  const path = geoPath().projection(projection);
  assert.deepStrictEqual(
    path({
      type: "LineString",
      coordinates: [
        [-20, 0],
        [20, 0],
      ],
    }),
    path({
      type: "LineString",
      coordinates: [
        [-10.5, 0],
        [10.5, 0],
      ],
    })
  );
});

it("clipPolygon interpolates when the intersections are on the same segment", function () {
  const clipPolygon = geoClipPolygon({
      type: "Polygon",
      coordinates: [
        [
          [-10, -11],
          [10, 10],
          [11, -10],
          [-10, -11],
        ],
      ],
    }),
    projection = geoEquirectangular().preclip(clipPolygon).precision(0.1),
    path = geoPath().projection(projection);
  assert.deepStrictEqual(
    path({
      type: "Polygon",
      coordinates: [
        [
          [0, -11],
          [1, -11],
          [1, -10],
          [0, -10],
          [0, -11],
        ],
      ],
    }).replace(/[.]\d+/g, ""),
    "M482,278L482,276L480,276L480,278L466,279L453,279L506,223L509,276L495,277Z"
  );
});

// the visible pieces of a line (in degrees)
function clipLine(polygon, coordinates) {
  const radians = Math.PI / 180, lines = [];
  const stream = geoClipPolygon(polygon)({
    lineStart() { lines.push([]); },
    point(x, y) { lines.at(-1).push([x / radians, y / radians]); },
    lineEnd() {}
  });
  stream.lineStart();
  for (const [x, y] of coordinates) stream.point(x * radians, y * radians);
  stream.lineEnd();
  return lines;
}

function assertPieces(lines, expected) {
  assert.strictEqual(lines.length, expected.length, JSON.stringify(lines));
  const ends = lines.map((line) => [line[0], line.at(-1)]).sort((a, b) => a[0][0] - b[0][0]);
  for (let i = 0; i < ends.length; ++i) {
    for (let j = 0; j < 2; ++j) {
      assert(Math.abs(ends[i][j][0] - expected[i][j][0]) < 1e-3 && Math.abs(ends[i][j][1] - expected[i][j][1]) < 0.05, JSON.stringify(ends));
    }
  }
}

const square = {type: "Polygon", coordinates: [[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]]};

it("clipPolygon clips a line with a polygon that crosses the antimeridian", () => {
  // vertices beyond 180°
  const polygon = {type: "Polygon", coordinates: [[[135, 24], [135, 54], [190, 54], [190, 24], [135, 24]]]};
  const parallel = Array.from({length: 145}, (_, i) => [-180 + 2.5 * i, 42]);
  assertPieces(clipLine(polygon, parallel), [[[-180, 42], [-170, 42]], [[135, 42], [180, 42]]]);
});

it("clipPolygon clips a line whose vertices are on the polygon’s edges", () => {
  assertPieces(clipLine(square, [[-5, 5], [0, 5], [5, 5], [15, 5]]), [[[0, 5], [10, 5]]]);
  assertPieces(clipLine(square, [[-5, 5], [5, 5], [10, 5], [15, 5]]), [[[0, 5], [10, 5]]]);
  assertPieces(clipLine(square, [[-5, 5], [0, 5], [5, 5], [10, 5], [15, 5]]), [[[0, 5], [10, 5]]]);
  assertPieces(clipLine(square, [[5, 5], [10, 5], [15, 5], [10, 6], [5, 6]]), [[[5, 5], [10, 5]], [[10, 6], [5, 6]]]);
});

it("clipPolygon clips a line whose vertices are the polygon’s vertices", () => {
  const polygon = {type: "Polygon", coordinates: [[[0, 0], [0, 5], [0, 10], [10, 10], [10, 5], [10, 0], [0, 0]]]};
  assertPieces(clipLine(polygon, [[-5, 5], [0, 5], [5, 5], [10, 5], [15, 5]]), [[[0, 5], [10, 5]]]);
  // touching a vertex from outside
  assertPieces(clipLine(polygon, [[15, 0], [10, 0], [15, -5]]), []);
});

it("clipPolygon clips graticule lines with a box whose edges go through their vertices", () => {
  // the parallel has vertices on the meridian edges
  const polygon = {type: "Polygon", coordinates: [[[0, -85], [0, -60], [90, -60], [90, -85], [0, -85]]]};
  const parallel = Array.from({length: 145}, (_, i) => [-180 + 2.5 * i, -80]);
  const lines = clipLine(polygon, parallel);
  assert.strictEqual(lines.length, 1, JSON.stringify(lines.map((line) => [line[0], line.at(-1)])));
  assert(Math.abs(lines[0][0][0]) < 1e-6 && Math.abs(lines[0].at(-1)[0] - 90) < 1e-6, JSON.stringify([lines[0][0], lines[0].at(-1)]));
});

it("clipPolygon clips a line along an edge of the polygon", () => {
  // a slit down to the equator, as in interrupted projections
  const e = 1e-7;
  const polygon = {type: "Polygon", coordinates: [[[-10, -10], [-10, 10], [-e, 10], [-e, 0], [e, 0], [e, 10], [10, 10], [10, -10], [-10, -10]]]};
  const lines = clipLine(polygon, [[-5, 0], [-2.5, 0], [0, 0], [2.5, 0], [5, 0]]);
  let visible = 0;
  for (const line of lines) visible += line.at(-1)[0] - line[0][0];
  assert(Math.abs(visible - 10) < 3 * e, JSON.stringify(lines));
});

// the exterior ring is clockwise, the holes counterclockwise
const exterior = [[-20, -20], [-20, 20], [20, 20], [20, -20], [-20, -20]];
const hole = [[-5, -5], [5, -5], [5, 5], [-5, 5], [-5, -5]];

it("clipPolygon cuts out a hole", () => {
  const path = geoPath(geoEquirectangular().scale(180 / Math.PI).translate([0, 0]).precision(0)
    .preclip(geoClipPolygon({type: "Polygon", coordinates: [exterior, hole]})));
  assert.strictEqual(path({type: "Point", coordinates: [0, 0]}), null);
  assert.strictEqual(path({type: "LineString", coordinates: [[-30, 0], [30, 0]]}), "M-20,0L-5,0M5,0L20,0");
  assert.strictEqual(path({type: "Polygon", coordinates: [[[-2, -2], [-2, 2], [2, 2], [2, -2], [-2, -2]]]}), null);
  const outline = "M-20,20L-20,-20L20,-20L20,20ZM-5,5L5,5L5,-5L-5,-5Z";
  assert.strictEqual(path({type: "Polygon", coordinates: [[[-30, -30], [-30, 30], [30, 30], [30, -30], [-30, -30]]]}), outline);
  assert.strictEqual(path({type: "Sphere"}), outline);
});

it("clipPolygon cuts out several holes, in each polygon of a MultiPolygon", () => {
  const hole2 = [[10, -5], [15, -5], [15, 5], [10, 5], [10, -5]];
  const square = [[30, -10], [30, 10], [40, 10], [40, -10], [30, -10]];
  const path = geoPath(geoEquirectangular().scale(180 / Math.PI).translate([0, 0]).precision(0)
    .preclip(geoClipPolygon({type: "MultiPolygon", coordinates: [[exterior, hole, hole2], [square]]})));
  assert.strictEqual(path({type: "Point", coordinates: [12.5, 0]}), null);
  assert.strictEqual(path({type: "LineString", coordinates: [[-30, 0], [50, 0]]}), "M-20,0L-5,0M5,0L10,0M15,0L20,0M30,0L40,0");
});

it("clipPolygon cuts out a hole whose longitudes wrap differently from the exterior’s", () => {
  const radians = Math.PI / 180;
  for (const coordinates of [
    [[[135, 24], [135, 54], [190, 54], [190, 24], [135, 24]], [[-175, 34], [-172, 34], [-172, 44], [-175, 44], [-175, 34]]],
    [[[-225, 24], [-225, 54], [-170, 54], [-170, 24], [-225, 24]], [[172, 34], [175, 34], [175, 44], [172, 44], [172, 34]]]
  ]) {
    // the clipped sphere is the clipping region
    const rings = [];
    geoClipPolygon({type: "Polygon", coordinates})({
      polygonStart() {}, polygonEnd() {},
      lineStart() { rings.push([]); },
      point(x, y) { rings.at(-1).push([x / radians, y / radians]); },
      lineEnd() { rings.at(-1).push(rings.at(-1)[0]); }
    }).sphere();
    assert(Math.abs(geoArea({type: "Polygon", coordinates: rings}) - geoArea({type: "Polygon", coordinates})) < 1e-12);
  }
});

it("clipPolygon clips a polygon that shares an edge with the clip polygon", () => {
  // two quadrilaterals that share the edge [0, 10] – [10, 0], and nothing else
  const region = [[0, 10], [10, 0], [0, -10], [-10, 0]];
  const subject = [[10, 0], [0, 10], [0, 20], [20, 0]];
  const rotate = (ring, k) => [...ring.slice(k), ...ring.slice(0, k), ring[k]];
  // whatever the first vertex of each ring
  for (let i = 0; i < 4; ++i) {
    for (let j = 0; j < 4; ++j) {
      const path = geoPath(geoEquirectangular().preclip(geoClipPolygon({type: "Polygon", coordinates: [rotate(region, i)]})));
      assert(path.area({type: "Polygon", coordinates: [rotate(subject, j)]}) < 1e-6, `first vertices ${region[i]} and ${subject[j]}`);
    }
  }
});

it("clipPolygon clips a polygon inside the clip polygon that shares a part of an edge", () => {
  const region = {type: "Polygon", coordinates: [[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]]};
  const subject = {type: "Polygon", coordinates: [[[5, 2], [5, 8], [10, 8], [10, 2], [5, 2]]]};
  const plain = geoPath(geoEquirectangular());
  const clipped = geoPath(geoEquirectangular().preclip(geoClipPolygon(region)));
  assert(Math.abs(clipped.area(subject) - plain.area(subject)) < 1e-6);
});

// the polygons drawn (in degrees), as a MultiPolygon
function clipPolygon(region, subject) {
  const radians = Math.PI / 180, coordinates = [];
  const stream = geoClipPolygon(region)({
    polygonStart() { coordinates.push([]); },
    lineStart() { coordinates.at(-1).push([]); },
    point(x, y) { coordinates.at(-1).at(-1).push([x / radians, y / radians]); },
    lineEnd() { coordinates.at(-1).at(-1).push(coordinates.at(-1).at(-1)[0]); },
    polygonEnd() {}
  });
  geoStream(subject, geoTransform({point(x, y) { this.stream.point(x * radians, y * radians); }}).stream(stream));
  return {type: "MultiPolygon", coordinates};
}

it("clipPolygon clips a polygon that shares vertices or parts of edges with the clip polygon", () => {
  const square = [[0, 0], [0, 10], [10, 10], [10, 0]];
  const rotate = (ring, k) => [...ring.slice(k), ...ring.slice(0, k), ring[k]];
  for (const [region, subject] of [
    // inside the region: touches an edge; has three vertices in common
    [[square], [[[0, 5], [6, 8], [6, 2]]]],
    [[square], [[[10, 10], [10, 0], [0, 0], [5, 5]]]],
    // touches an edge, and crosses another
    [[square], [[[0, 5], [6, 8], [12, 5], [6, 2]]]],
    // touches an edge of a hole
    [[[[-30, -30], [-30, 40], [50, 40], [50, -30]], [[-20, -20], [-10, -20], [20, 0], [0, 0], [-20, 0]]], [[[10, 0], [10, 20], [-10, 10]]]],
    // contains the region, which has a vertex on one of its edges
    [[[[-20, 0], [0, 10], [-10, 0]]], [[[-20, 20], [-20, -20], [20, 10]]]],
    // the complement of the region, with one more vertex
    [[[[-10, -10], [-10, -20], [0, -20]]], [[[0, -20], [-10, -20], [-10, -15], [-10, -10]]]],
    // crosses the region, and has two vertices in common
    [[[[20, -20], [10, -20], [0, -20], [-10, 20], [10, 0], [20, 0]]], [[[20, -20], [-20, -10], [-10, 20], [0, 10]]]],
    // crosses the region, with an edge through one of its vertices
    [[[[20, -10], [20, 10], [10, 20], [0, -10]]], [[[0, 0], [20, -20], [0, -20]]]],
    // inside the region (the complement of a triangle); an edge 175° long starts
    // in the middle of the first edge of the region, and runs along it
    [[[[0, 0], [40, 0], [20, 20]]], [[[10, 0], [-175, 0], [60, -30]]]]
  ]) {
    // whatever the first vertex of each ring
    for (let i = 0; i < 6; ++i) {
      for (let j = 0; j < 6; ++j) {
        const r = {type: "Polygon", coordinates: region.map((ring) => rotate(ring, i % ring.length))};
        const s = {type: "Polygon", coordinates: subject.map((ring) => rotate(ring, j % ring.length))};
        const clipped = clipPolygon(r, s);
        const message = JSON.stringify([r.coordinates, s.coordinates, clipped.coordinates]);
        assert(clipped.coordinates.flat().every((ring) => ring.length > 3), message);
        // a point is drawn if and only if it is in the region and in the subject
        for (let x = -27.3; x < 30; x += 5) {
          for (let y = -26.1; y < 30; y += 5) {
            assert.strictEqual(geoContains(clipped, [x, y]), geoContains(r, [x, y]) && geoContains(s, [x, y]), message);
          }
        }
      }
    }
  }
});

it("clipPolygon reads the last point of a ring of the clip polygon as its first", () => {
  // closed up to rounding, as the rings of d3.geoCircle (d3-geo 3.1.2)
  const region = {type: "Polygon", coordinates: [[[0, 0], [0, 10], [10, 10], [10, 0], [-1e-13, -1e-13]]]};
  // a line and a polygon through the first vertex
  assertPieces(clipLine(region, [[-5, -5], [5, 5]]), [[[0, 0], [5, 5]]]);
  const triangle = {type: "Polygon", coordinates: [[[0, 0], [5, 8], [8, 5], [0, 0]]]};
  assert(Math.abs(geoArea(clipPolygon(region, triangle)) - geoArea(triangle)) < 1e-12);
});

it("clipPolygon clips a polygon that is the complement of a ring with a wide edge near a pole", () => {
  // the subject is the sphere without a ring; the edge from [20, 55] to
  // [-125, 80] passes near the North pole. The region is inside the subject
  const region = {type: "Polygon", coordinates: [[[100, -40], [100, -30], [110, -30], [110, -40], [100, -40]]]};
  const subject = {type: "Polygon", coordinates: [[[20, 55], [-125, 80], [-35, 75], [-15, 55], [20, 55]]]};
  assert(Math.abs(geoArea(clipPolygon(region, subject)) - geoArea(region)) < 1e-12);
});

it("a polygon clips itself", () => {
  const square = {type: "Polygon", coordinates: [[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]]};
  const plain = geoPath(geoEquirectangular());
  const clipped = geoPath(geoEquirectangular().preclip(geoClipPolygon(square)));
  assert(Math.abs(clipped.area(square) - plain.area(square)) < 1e-6);
});

it("clipPolygon clips a polygon whose hole is the clip polygon, and a polygon that fills a hole of the clip polygon", () => {
  const inner = [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]];
  const island = {type: "Polygon", coordinates: [inner]};
  const around = {type: "Polygon", coordinates: [[[-10, -10], [-10, 20], [20, 20], [20, -10], [-10, -10]], inner.slice().reverse()]};
  assert(geoPath(geoEquirectangular().preclip(geoClipPolygon(island))).area(around) < 1e-6);
  assert(geoPath(geoEquirectangular().preclip(geoClipPolygon(around))).area(island) < 1e-6);
});

it("clipPolygon draws one polygon when the clip polygon is made of several polygons", () => {
  const west = [[[-30, 0], [-30, 10], [-20, 10], [-20, 0], [-30, 0]]];
  const east = [[[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]];
  const clip = (coordinates) => geoEquirectangular().preclip(geoClipPolygon({type: "MultiPolygon", coordinates}));
  // the exterior crosses the west polygon and goes around the east polygon
  const exterior = [[-25, -20], [-25, 30], [40, 30], [40, -20], [-25, -20]];
  for (const hole of [
    [[2, 2], [8, 2], [8, 8], [2, 8], [2, 2]], // inside the east polygon
    east[0].slice().reverse() // the east polygon
  ]) {
    const subject = {type: "Polygon", coordinates: [exterior, hole]};
    // polygons do not nest, and the rings are inside a polygon
    let open = false, nested = 0, outside = 0;
    geoStream(subject, clip([west, east]).stream({
      point() {},
      lineStart() { if (!open) ++outside; },
      lineEnd() {},
      polygonStart() { if (open) ++nested; open = true; },
      polygonEnd() { open = false; }
    }));
    assert.deepStrictEqual({nested, outside}, {nested: 0, outside: 0});
    // the same area as with each polygon alone
    const area = geoPath(clip([west])).area(subject) + geoPath(clip([east])).area(subject);
    assert(area > 1 && Math.abs(geoPath(clip([west, east])).area(subject) - area) < 1e-6);
  }
});

it("clipPolygon ignores the rings of the clip polygon that have no area", () => {
  const square = [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]];
  const subject = {type: "Polygon", coordinates: [[[-20, -20], [-20, 30], [30, 30], [30, -20], [-20, -20]]]};
  const clip = (coordinates) => geoEquirectangular().preclip(geoClipPolygon({type: "MultiPolygon", coordinates}));
  const area = geoPath(clip([[square]])).area(subject);
  assert(area > 1);
  for (const ring of [
    [[5, 5], [5, 5], [5, 5], [5, 5]], // a point
    [[5, 5], [6, 6], [5, 5]], // two different vertices
    [[15, 5], [15, 5], [15, 5], [15, 5]] // a point outside the square
  ]) {
    for (const coordinates of [
      [[square, ring]], // as a hole
      [[square], [ring]], // as another polygon
      [[ring], [square]]
    ]) {
      assert(Math.abs(geoPath(clip(coordinates)).area(subject) - area) < 1e-6);
      let rings = 0;
      geoStream(subject, clip(coordinates).stream({point() {}, lineStart() { ++rings; }, lineEnd() {}, polygonStart() {}, polygonEnd() {}}));
      assert.strictEqual(rings, 1);
    }
  }
});
