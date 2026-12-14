import assert from "node:assert";
import {it} from "vitest";
import {geoDistance, geoPath, geoRotation} from "d3-geo";
import {geoCalm} from "../src/index.js";

const w1 = 1.4021821053254548, side = w1 * Math.sqrt(3), height = 1.5 * w1;

// the outline of the map, in raw units
function outline(projection) {
  const k = 1000, points = [];
  geoPath(projection.scale(k).translate([0, 0]).precision(0.01)).context({
    moveTo: (x, y) => points.push([x / k, -y / k]),
    lineTo: (x, y) => points.push([x / k, -y / k]),
    closePath() {}
  })({type: "Sphere"});
  return points;
}

it("CALM puts the vertices of the tetrahedron on the top and bottom edges", function () {
  const projection = geoCalm().scale(1).translate([0, 0]);
  const rotation = geoRotation(projection.rotate());
  const a = Math.sqrt(2 / 3), b = Math.sqrt(2) / 3, degrees = 180 / Math.PI;
  const vertices = [[-1 / 3, 0, 2 * b], [-1 / 3, -a, -b], [1, 0, 0], [-1 / 3, a, -b]];
  const expected = [[-20.87557, -7.00589], [95.86955, -28.67886], [143, 77], [-135.15647, -21.86982]];
  vertices.forEach(([x, y, z], n) => {
    const vertex = rotation.invert([Math.atan2(y, x) * degrees, Math.asin(z) * degrees]);
    assert(geoDistance(vertex, expected[n]) < 1e-7, `${vertex}`);
    const [, py] = projection(vertex);
    assert(Math.abs(-py - (n % 2 ? -height / 2 : height / 2)) < 1e-7, `${vertex}: ${py}`);
  });
});

it("CALM inverts its projection", function () {
  for (const shift of [-0.072, 0, 0.3]) {
    const projection = geoCalm().shift(shift);
    for (let y = -89.5; y < 90; y += 5) {
      for (let x = -180; x < 180; x += 5) {
        const p = projection.invert(projection([x, y]));
        assert(geoDistance(p, [x, y]) < 1e-9, `${shift}: [${x}, ${y}] inverts to ${p}`);
      }
    }
  }
});

it("CALM wraps around horizontally", function () {
  const projection = geoCalm().scale(1).translate([0, 0]);
  for (let y = -height / 2 + 0.05; y < height / 2; y += 0.1) {
    const a = projection.invert([-side + 1e-9, -y]),
      b = projection.invert([side - 1e-9, -y]);
    assert(geoDistance(a, b) < 1e-6, `${y}: ${a} ${b}`);
  }
});

it("CALM.shift moves the map by a fraction of its width", function () {
  const a = geoCalm().shift(0).scale(1).translate([0, 0]),
    b = geoCalm().shift(0.1).scale(1).translate([0, 0]);
  for (const point of [[-20, 10], [40, -30], [100, 60]]) {
    const pa = a(point), pb = b(point);
    assert(Math.abs(pb[0] - pa[0] - 0.2 * side) < 1e-9, `${point}: ${pa} ${pb}`);
    assert(Math.abs(pb[1] - pa[1]) < 1e-9, `${point}: ${pa} ${pb}`);
  }
});

it("CALM clips to its frame, for any shift", function () {
  // the position along the frame, clockwise from the bottom left corner
  const perimeter = 2 * height + 4 * side;
  const along = ([x, y]) => {
    const left = x + side, right = side - x, bottom = y + height / 2, top = height / 2 - y;
    const m = Math.min(left, right, bottom, top);
    return m === left ? bottom
      : m === top ? height + left
      : m === right ? height + 2 * side + top
      : 2 * height + 2 * side + right;
  };
  const shifts = [-0.072, 0.1, 1 / 3];
  for (const base of [0, 0.25, 0.5, 0.75]) {
    for (const d of [0, 1e-7, 1e-5, 1e-4, 1e-3]) shifts.push(base + d, base - d);
  }
  for (const shift of shifts) {
    const points = outline(geoCalm().shift(shift));
    let area = 0, turns = 0;
    for (let i = 0; i < points.length; ++i) {
      const [x0, y0] = points[i], [x1, y1] = points[(i + 1) % points.length];
      area += x0 * y1 - x1 * y0;
      assert(Math.abs(x0) <= side && Math.abs(y0) <= height / 2, `${shift}: [${x0}, ${y0}]`);
      // the outline goes once around the frame, without going back
      let step = along([x1, y1]) - along([x0, y0]);
      if (step < -perimeter / 2) (step += perimeter), ++turns;
      assert(step > -1e-3, `${shift}: [${x0}, ${y0}] → [${x1}, ${y1}]`);
    }
    assert.strictEqual(turns, 1, `${shift}`);
    // all but a margin of 1e-4 around the frame
    assert(Math.abs(Math.abs(area / 2) / (2 * side * height) - 1) < 1e-4, `${shift}: ${area / 2}`);
  }
});
