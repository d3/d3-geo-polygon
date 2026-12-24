import assert from "node:assert";
import {it} from "vitest";
import { geoDistance } from "d3-geo";
import {
  geoAirocean,
  geoCahillKeyes,
  geoCahillKeyesRaw,
  geoComplexLog,
  geoCox,
  geoCubic,
  geoDodecahedral,
  geoIcosahedral,
  geoIsea,
  geoImago,
  geoImagoBlock,
  geoPolyhedralButterfly,
  geoPolyhedralCollignon,
  geoPolyhedralWaterman,
  geoRhombic,
  geoTetrahedralLee,
} from "d3-geo-polygon";
import { assertProjectionEqual } from "./asserts.js";

function assertInverse(projection, location, delta = 1e-6) {
  const p = projection.invert(projection(location));
  assert(p && geoDistance(p, location) < delta, `[${location}] inverts to ${p}`);
}

function assertInverseGrid(projection, step, offset = 0, delta = 1e-6) {
  for (let y = -90 + offset; y <= 90; y += step) {
    for (let x = -180 + offset; x <= 180; x += step) {
      assertInverse(projection, [x, y], delta);
    }
  }
}

it("inverse polyhedrals", function () {
  [geoAirocean(), geoCubic(), geoIcosahedral(), geoDodecahedral(), geoPolyhedralCollignon()].forEach(
    function (projection) {
      [
        [-23, 12],
        [10, 10],
        [100, -45],
      ].forEach(function (location) {
        projection.angle(Math.random() * 360);
        assertProjectionEqual(projection, location, projection(location), 1e-5);
      });
    }
  );
});

it("inverse Collignon, inside the faces", function () {
  assertInverseGrid(geoPolyhedralCollignon(), 5, 2.5);
});

it("inverse airocean, precision", function () {
  assertInverseGrid(geoAirocean(), 10, 5, 1e-10);
});

it("inverse polyhedrals, on the edges of the faces", function () {
  [
    geoCubic(),
    geoIcosahedral(),
    geoPolyhedralButterfly(),
    geoPolyhedralCollignon(),
    geoPolyhedralWaterman(),
    geoRhombic(),
  ].forEach((projection) => assertInverseGrid(projection, 10));
});

it("inverse polyhedral, when the tree does not hold all the faces", function () {
  const projection = geoRhombic().parents([-1, 0, 6, 2, 1, 9, 11, 3, 4, 8, 6, 10]);
  // the points that are drawn invert to themselves
  let drawn = 0;
  for (let y = -85; y <= 85; y += 10) {
    for (let x = -175; x <= 175; x += 10) {
      projection.stream({point() { ++drawn; assertInverse(projection, [x, y]); }}).point(x, y);
    }
  }
  assert(drawn > 100 && drawn < 500, `${drawn} points are drawn`);
  // the points of the plane that belong to no face of the tree do not throw
  for (let y = 0; y <= 500; y += 50) {
    for (let x = 0; x <= 960; x += 60) projection.invert([x, y]);
  }
});

it("inverse Cox", function () {
  const projection = geoCox();
  assertInverseGrid(projection, 5);
  // the points outside the triangle have no inverse
  assert.strictEqual(projection.invert([0, 0]), null);
  assert.strictEqual(projection.invert([200, 250]), null);
});

it("inverse Isea", function () {
  assertInverseGrid(geoIsea(), 5);
});

it("inverse Imago, tetrahedralLee", function () {
  [geoImago(), geoImagoBlock(), geoTetrahedralLee()].forEach(function (
    projection
  ) {
    [
      [-23, 12],
      [10, 10],
      [100, -45],
    ].forEach(function (location) {
      projection.angle(Math.random() * 360);
      assertProjectionEqual(projection, location, projection(location), 1e-5);
    });
  });
});

it("inverse tetrahedralLee, near the vertices", function () {
  const projection = geoTetrahedralLee();
  const phi = Math.asin(1 / 3) * 180 / Math.PI;
  for (const d of [1e-4, 1e-2, 0.5]) {
    for (let x = 0; x < 360; x += 45) assertInverse(projection, [x, d - 90]);
    for (const [x, y] of [[-30, phi], [-150, phi], [90, phi]]) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        assertInverse(projection, [x + dx * d, y + dy * d]);
      }
    }
  }
});

it("inverse Cahill-Keyes", function () {
  [geoCahillKeyes()].forEach(function (projection) {
    [
      [-23, 12],
      [10, 10],
      [100, -45],
    ].forEach(function (location) {
      projection.angle(Math.random() * 360);
      assertProjectionEqual(projection, location, projection(location), 1e-5);
    });
  });
});

it("inverse Cahill-Keyes, near the poles", function () {
  const projection = geoCahillKeyes();
  for (const y of [89.9, 89.99, 89.999, 90]) {
    for (let x = -175; x < 180; x += 10) {
      assertInverse(projection, [x, y]);
      assertInverse(projection, [x, -y]);
    }
  }
});

it("inverse Cahill-Keyes, on a grid and on the cuts", function () {
  const projection = geoCahillKeyes();
  assertInverseGrid(projection, 10, 5);
  assertInverse(projection, [-110, -35]);
  assertInverse(projection, [160, 10]);
  for (let x = -180; x < 180; x += 5) {
    assertInverse(projection, [x, 74.95]);
    assertInverse(projection, [x, -74.95]);
  }
});

it("inverse Cahill-Keyes, outside the map", function () {
  const projection = geoCahillKeyes();
  for (const p of [[0, 250], [120, 100], [480, 500], [840, 100], [960, 250]])
    assert.strictEqual(projection.invert(p), undefined, `[${p}]`);
  assert.deepStrictEqual(geoCahillKeyesRaw(10000).invert(-30000, -20000), [NaN, NaN]);
});

it("inverse complex log", function () {
  [geoComplexLog()].forEach(function (projection) {
    [
      [0, 0],
      [-23, 12],
      [10, 10],
      [100, -45],
    ].forEach(function (location) {
      projection.angle(Math.random() * 360);
      assertProjectionEqual(projection, location, projection(location), 1e-5);
    });
  });
});
