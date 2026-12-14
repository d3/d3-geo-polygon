import {extent, least} from "d3-array";
import {geoArea, geoBounds as bounds, geoCentroid as centroid, geoInterpolate as interpolate, geoProjection as projection} from "d3-geo";
import clipPolygon from "../clip/polygon.js";
import {cartesianDegrees, cartesianDot} from "../cartesian.js";
import {abs, degrees, epsilon, max, min, pi, radians} from "../math.js";
import matrix, {multiply, inverse} from "./matrix.js";
import pointEqual from "../pointEqual.js";

// Creates a polyhedral projection.
//  * tree: a spanning tree of polygon faces.  Nodes are automatically
//    augmented with a transform matrix.
//  * face: a function that returns the appropriate node for a given {lambda, phi}
//    point (radians).
export default function(tree, face) {
  const nodes = [];

  recurse(tree, {transform: null});

  function recurse(node, parent) {
    nodes.push(node);
    node.edges = faceEdges(node.face);
    // Find shared edge.
    if (parent.face) {
      const shared = node.shared = sharedEdge(node.face, parent.face);
      const m = matrix(shared.map(parent.project), shared.map(node.project));
      node.transform = parent.transform ? multiply(parent.transform, m) : m;
      // Replace shared edge in parent edges array.
      let edges = parent.edges;
      for (let i = 0, n = edges.length; i < n; ++i) {
        if (pointEqual(shared[0], edges[i][1]) && pointEqual(shared[1], edges[i][0])) edges[i] = node;
        if (pointEqual(shared[0], edges[i][0]) && pointEqual(shared[1], edges[i][1])) edges[i] = node;
      }
      edges = node.edges;
      for (let i = 0, n = edges.length; i < n; ++i) {
        if (pointEqual(shared[0], edges[i][0]) && pointEqual(shared[1], edges[i][1])) edges[i] = parent;
        if (pointEqual(shared[0], edges[i][1]) && pointEqual(shared[1], edges[i][0])) edges[i] = parent;
      }
    } else {
      node.transform = parent.transform;
    }
    if (node.children) node.children.forEach((child) => recurse(child, node));
    return node;
  }

  function forward(lambda, phi) {
    const node = face(lambda, phi);
    const point = node.project([lambda * degrees, phi * degrees]);
    const t  = node.transform;
    return t
      ? [t[0] * point[0] + t[1] * point[1] + t[2], -(t[3] * point[0] + t[4] * point[1] + t[5])]
      : [point[0], -point[1]];
  }

  if (hasInverse(tree)) forward.invert = function(x, y) {
    const candidates = [];
    const coordinates = faceInvert(x, -y, candidates) || faceInvertNear(candidates);
    return coordinates && (coordinates[0] *= radians, coordinates[1] *= radians, coordinates);
  };

  // Tries first the face whose projected centroid is nearest, then the face
  // that contains the inverted point, and so on; then all the other faces.
  function faceInvert(x, y, candidates) {
    const tried = new Set();
    let next = least(nodes, ({center: [u, v]}) => (x - u) ** 2 + (y - v) ** 2);
    for (let i = 0; next || i < nodes.length;) {
      const node = next || nodes[i++];
      next = null;
      if (tried.has(node)) continue;
      if (tried.size === 2 && !inOutline(x, y)) return; // two faces failed: is the point on the map?
      tried.add(node);
      const invert = node.project.invert, t = node.inverse;
      const p = invert && invert(t ? [t[0] * x + t[1] * y + t[2], t[3] * x + t[4] * y + t[5]] : [x, y]);
      if (p && !isNaN(p[0])) {
        const face = faceDegrees(p);
        if (node === face) return p;
        candidates.push([node, p]);
        if (nodes.includes(face)) next = face; // the tree might not hold all the faces
      }
    }
  }

  // A point on the edge of a face can be assigned to a neighboring face by
  // rounding; accept it if it is in the face once moved slightly towards the
  // face’s centroid. Skip the points that are farther from the centroid than all
  // the vertices of the face, even after that move (shorter than π ε): they are
  // not in the face, if the face function agrees with the face’s polygon.
  function faceInvertNear(candidates) {
    for (const [node, p] of candidates) {
      if (cartesianDot(node.axis, cartesianDegrees(p)) >= node.cosRadius - pi * epsilon
          && node === faceDegrees(interpolate(p, node.centroid)(epsilon))) return p;
    }
  }

  function faceDegrees(coordinates) {
    return face(coordinates[0] * radians, coordinates[1] * radians);
  }

  const proj = projection(forward);

  // run around the mesh of faces and stream all vertices to create the clipping polygon
  const p = [];
  const geometry = {type: "MultiPolygon", coordinates: [[p]]};
  outline({point: (lambda, phi) => p.push([lambda, phi])}, tree);
  p.push(p[0]);
  // the faces’ inverse transforms and projected centroids, for the inverse; the
  // centroids in cartesian coordinates, and the cosine of the angle to the
  // farthest vertex
  for (const node of nodes) {
    const t = node.transform, c = node.project(node.centroid), a = cartesianDegrees(node.centroid);
    node.inverse = t && inverse(t);
    node.center = t ? [t[0] * c[0] + t[1] * c[1] + t[2], t[3] * c[0] + t[4] * c[1] + t[5]] : c;
    node.axis = a;
    node.cosRadius = min(...node.face.map((v) => cartesianDot(a, cartesianDegrees(v))));
  }
  const clip = clipPolygon(geometry).clipPoint(geoArea(geometry) < 4 * Math.PI - 0.1);
  proj.preclip(clip);

  // Whether a point of the plane is on the map: inside the outline of the map,
  // resampled to within 1e-6, or near it, within epsilon of the map’s size, as
  // the clipping polygon is moved into the faces by epsilon (see outline).
  let rings, tolerance2;
  function inOutline(x, y) {
    if (!rings) {
      const [xc, yc] = forward(0, 0); // d3 centers the plane on [0°, 0°]
      let ring;
      rings = [];
      projection(forward).scale(1).translate([0, 0]).precision(1e-6).preclip(clip).stream({
        polygonStart() {}, polygonEnd() {}, lineEnd() {},
        lineStart() { rings.push(ring = []); },
        point(x, y) { ring.push([x + xc, y - yc]); }
      }).sphere();
      const [x0, x1] = extent(rings.flat(), (d) => d[0]), [y0, y1] = extent(rings.flat(), (d) => d[1]);
      tolerance2 = (epsilon * max(x1 - x0, y1 - y0)) ** 2;
    }
    let inside = false, d2 = Infinity;
    for (const ring of rings) {
      for (let i = 0, n = ring.length, [x0, y0] = ring[n - 1]; i < n; ++i) {
        const [x1, y1] = ring[i], dx = x1 - x0, dy = y1 - y0;
        const t = max(0, min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy) || 0));
        if ((y1 > y) !== (y0 > y) && x < x0 + dx * (y - y0) / dy) inside = !inside;
        d2 = min(d2, (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2);
        x0 = x1, y0 = y1;
      }
    }
    return inside || d2 < tolerance2;
  }
  proj.tree = function() { return tree; };
  
  return proj;
}

function outline(stream, node, parent) {
  let point,
      edges = node.edges,
      n = edges.length,
      edge,
      multiPoint = {type: "MultiPoint", coordinates: node.face},
      notPoles = node.face.filter(function(d) { return abs(d[1]) !== 90; }),
      b = bounds({type: "MultiPoint", coordinates: notPoles}),
      inside = false,
      j = -1,
      dx = b[1][0] - b[0][0];
  // TODO
  node.centroid = dx === 180 || dx === 360
      ? [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2]
      : centroid(multiPoint);
  // First find the shared edge…
  if (parent) while (++j < n) {
    if (edges[j] === parent) break;
  }
  ++j;
  for (let i = 0; i < n; ++i) {
    edge = edges[(i + j) % n];
    if (Array.isArray(edge)) {
      if (!inside) {
        stream.point((point = interpolate(edge[0], node.centroid)(epsilon))[0], point[1]);
        inside = true;
      }
      stream.point((point = interpolate(edge[1], node.centroid)(epsilon))[0], point[1]);
    } else {
      inside = false;
      if (edge !== parent) outline(stream, edge, node);
    }
  }
}

// Finds a shared edge given two clockwise polygons.
function sharedEdge(a, b) {
  const n = a.length;
  let x, y, found = null;
  for (let i = 0; i < n; ++i) {
    x = a[i];
    for (let j = b.length; --j >= 0;) {
      y = b[j];
      if (x[0] === y[0] && x[1] === y[1]) {
        if (found) return [found, x];
        found = x;
      }
    }
  }
}

// Converts an array of n face vertices to an array of n + 1 edges.
function faceEdges(face) {
  const n = face.length;
  const edges = [];
  for (let i = 0, a = face[n - 1]; i < n; ++i) edges.push([a, a = face[i]]);
  return edges;
}

// Attaches each face to its parent: parents[i] is the index of the parent of
// face i (-1 for the root).
export function attach(faces, parents) {
  parents.forEach((d, i) => {
    const parent = faces[d];
    parent && (parent.children || (parent.children = [])).push(faces[i]);
  });
}

function hasInverse(node) {
  return node.project.invert || node.children && node.children.some(hasInverse);
}
