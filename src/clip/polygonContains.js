// Is the point inside the polygon? A copy of d3-geo’s polygonContains as of
// https://github.com/d3/d3-geo/pull/300, for coordinates in radians; to be
// replaced by geoContains when d3-geo has it. The rings need not be closed.
import {Adder} from "d3-array";
import {cartesian, cartesianCross, cartesianDot} from "../cartesian.js";
import {abs, atan2, cos, epsilon, epsilon2, pi, sign, sin} from "../math.js";

const tau = 2 * pi, quarterPi = pi / 4;

function longitude([lambda]) {
  return abs(lambda) <= pi ? lambda : sign(lambda) * ((abs(lambda) + pi) % tau - pi);
}

// Half the area of the polygon, measured along the great arcs (see geoArea).
function area(polygon) {
  const sum = new Adder();
  for (const ring of polygon) {
    if (!ring.length) continue;
    let [lambda0, phi0] = ring[ring.length - 1],
        cosPhi0 = cos(phi0 = phi0 / 2 + quarterPi),
        sinPhi0 = sin(phi0);
    for (let [lambda, phi] of ring) {
      const cosPhi = cos(phi = phi / 2 + quarterPi),
          sinPhi = sin(phi),
          dLambda = lambda - lambda0,
          sdLambda = dLambda >= 0 ? 1 : -1,
          adLambda = sdLambda * dLambda,
          k = sinPhi0 * sinPhi;
      sum.add(atan2(k * sdLambda * sin(adLambda), cosPhi0 * cosPhi + k * cos(adLambda)));
      lambda0 = lambda, cosPhi0 = cosPhi, sinPhi0 = sinPhi;
    }
  }
  return +sum;
}

// Whether an odd number of edges cross the meridian of the point between the
// point and the South pole. The point is then north of the great circle of the
// edge: on the left of an edge that goes east (direction 1). The North pole is
// north of every edge, and the South pole of none.
function crossings(edges, lambda, phi) {
  const point = cartesian([lambda, phi]),
      pole = abs(point[2]) === 1 && point[2];
  let odd = 0;
  for (let i = 0, n = edges.length; i < n; i += 5) {
    const arc = cartesianCross(cartesian([edges[i], edges[i + 1]]), cartesian([edges[i + 2], edges[i + 3]]));
    odd ^= (pole || edges[i + 4] * cartesianDot(arc, point)) > 0;
  }
  return odd;
}

export default function(polygon, point) {
  const lambda = longitude(point), edges = [];
  let angle = 0, sum = 0, bound = 0;

  for (const ring of polygon) {
    if (!ring.length) continue;
    const point0 = ring[ring.length - 1];
    let lambda0 = longitude(point0),
        phi0 = point0[1],
        y0 = phi0 * (pi - abs(phi0));

    for (const point1 of ring) {
      const lambda1 = longitude(point1),
          phi1 = point1[1],
          y1 = phi1 * (pi - abs(phi1)),
          antimeridian = abs(lambda1 - lambda0) > pi;
      let delta = lambda1 - lambda0;

      // Are the longitudes either side of the point’s meridian (lambda)?
      if (antimeridian ^ lambda0 >= lambda ^ lambda1 >= lambda) edges.push(lambda0, phi0, lambda1, phi1, antimeridian ^ delta >= 0 ? 1 : -1);

      // Across the antimeridian, the edge goes the short way round.
      if (antimeridian) delta -= delta > 0 ? tau : -tau;
      angle += delta;

      // 2π times the area under the edge, as if it were straight in the plane
      // (λ, y), y = φ (1 − |φ| / π); and |Δλ| (Δλ² + 3 Δφ²), eight times a bound
      // on how far this is from the area under the great arc in that plane.
      sum += delta * (y0 + y1);
      bound += abs(delta) * (delta * delta + 3 * (phi1 - phi0) * (phi1 - phi0));
      lambda0 = lambda1, phi0 = phi1, y0 = y1;
    }
  }

  // The South pole is inside if the polygon winds around it in a clockwise
  // direction, or does not wind around it and has a negative area. A region is
  // smaller in the plane (λ, y) than on the sphere, with the same orientation:
  // if the area in the plane exceeds the bound, its sign is the right one;
  // otherwise the area is measured along the great arcs. The point is on the
  // same side as the South pole if an even number of edges are between them.
  bound *= quarterPi;
  return (angle > epsilon || angle > -epsilon && (sum + bound < -2 * tau * epsilon2 || sum <= bound && area(polygon) < -epsilon2)) ^ (edges.length && crossings(edges, lambda, point[1]));
}
