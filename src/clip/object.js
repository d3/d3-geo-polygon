import {group} from "d3-array";
import {geoArea, geoContains, geoInterpolate, geoStream, geoTransform} from "d3-geo";
import {degrees, radians} from "../math.js";

// Returns a copy of the GeoJSON object, clipped on the sphere. The clip function
// transforms streams in radians, like projection.preclip.
export default function(object, clip) {
  switch (object && object.type) {
    case "FeatureCollection": return {...object, features: object.features.map((d) => clipFeature(d, clip))};
    case "Feature": return clipFeature(object, clip);
    default: return clipGeometry(object, clip);
  }
}

function clipFeature(feature, clip) {
  return {...feature, geometry: clipGeometry(feature.geometry, clip)};
}

function clipGeometry(geometry, clip) {
  if (!geometry) return null;
  if (geometry.type === "GeometryCollection") {
    return {...geometry, geometries: geometry.geometries.map((d) => clipGeometry(d, clip)).filter((d) => d)};
  }
  const sink = collect();
  geoStream(geometry, scale(radians).stream(clip(scale(degrees).stream(sink))));
  return sink.result();
}

function scale(k) {
  return geoTransform({point(x, y) { this.stream.point(x * k, y * k); }});
}

// A stream that collects a geometry.
function collect() {
  const points = [], lines = [], polygons = [];
  let sphere = false, line = null, rings = null;
  return {
    point(x, y) { (line || points).push([x, y]); },
    lineStart() { line = []; },
    lineEnd() {
      if (rings && line.length) line.push(line[0].slice()); // close the ring
      if (line.length > (rings ? 3 : 1)) (rings || lines).push(line);
      line = null;
    },
    polygonStart() { rings = []; },
    polygonEnd() { polygons.push(...assemble(rings)), rings = null; },
    sphere() { sphere = true; },
    result() {
      return sphere ? {type: "Sphere"}
        : polygons.length ? geometry("Polygon", polygons)
        : lines.length ? geometry("LineString", lines)
        : points.length ? geometry("Point", points)
        : null;
    }
  };
}

function geometry(type, coordinates) {
  return coordinates.length > 1 ? {type: `Multi${type}`, coordinates} : {type, coordinates: coordinates[0]};
}

// The clip can cut a polygon into several ones. Two rings bound the same polygon
// if they are on the same side of all the rings. The exterior ring is the one
// that encloses the smallest area (a hole encloses all the rest of the sphere).
function assemble(rings) {
  if (rings.length < 2) return rings.length ? [rings] : [];
  const polygons = rings.map((ring) => ({type: "Polygon", coordinates: [ring]}));
  const sides = (ring) => {
    const point = geoInterpolate(ring[0], ring[1])(0.5);
    return polygons.map((p) => p.coordinates[0] === ring || geoContains(p, point)).join();
  };
  const area = new Map(polygons.map((p) => [p.coordinates[0], geoArea(p)]));
  return Array.from(group(rings, sides).values(), (rings) => rings.sort((a, b) => area.get(a) - area.get(b)));
}
