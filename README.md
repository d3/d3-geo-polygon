# d3-geo-polygon

Clipping and geometric operations for spherical polygons.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/dodecahedral-dark.png">
  <img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/dodecahedral.png">
</picture>

```js run=false
const projection = geoDodecahedral();
```

This module introduces a dozen projections that need polygon clipping. It can also be used to clip a projection with an arbitrary polygon:

```js run=false
const projection = geoEquirectangular()
    .preclip(geoClipPolygon({
      type: "Polygon",
      coordinates: [[[-10, -10], [-10, 10], [10, 10], [10, -10], [-10, -10]]]
    }));
```

## Installing

In [Observable Notebooks 2.0](https://observablehq.com/notebook-kit/) and Notebook Kit, import d3-geo-polygon with the `npm:` protocol:

```js run=false
import {geoCubic} from "npm:d3-geo-polygon@2";

const projection = geoCubic();
```

If you use npm, `npm install d3-geo-polygon`. You can also download the [latest release on GitHub](https://github.com/d3/d3-geo-polygon/releases/latest). For vanilla HTML in modern browsers, import d3-geo-polygon from esm.sh:

```html run=false
<script type="module">
import {geoCubic} from "https://esm.sh/d3-geo-polygon@2";
const projection = geoCubic();
</script>
```

For legacy environments, you can load d3-geo-polygon’s UMD bundle from an npm-based CDN such as jsDelivr; a `d3` global is exported:

```html run=false
<script src="https://cdn.jsdelivr.net/npm/d3-array@3"></script>
<script src="https://cdn.jsdelivr.net/npm/d3-geo@3"></script>
<script src="https://cdn.jsdelivr.net/npm/d3-geo-projection@4"></script>
<script src="https://cdn.jsdelivr.net/npm/d3-geo-polygon@2"></script>
<script>

const projection = d3.geoCubic();

</script>
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://observablehq.observablehq.cloud/oss-analytics/d3-geo-polygon/downloads-dark.svg">
  <img alt="Daily downloads of d3-geo-polygon" src="https://observablehq.observablehq.cloud/oss-analytics/d3-geo-polygon/downloads.svg">
</picture>

<sub>Daily downloads of d3-geo-polygon · [oss-analytics](https://observablehq.observablehq.cloud/oss-analytics/@d3/d3-geo-polygon)</sub>

## API Reference

<a name="geoClipPolygon" href="#geoClipPolygon">#</a> d3.<b>geoClipPolygon</b>(<i>polygon</i>) · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/clip/polygon.js), [Examples](https://observablehq.com/@d3/spherical-clipping)

Given a GeoJSON *polygon* or *multipolygon*, returns a clip function suitable for [_projection_.preclip](https://d3js.org/d3-geo/projection#projection_preclip).

<a name="polygon" href="#polygon">#</a> clip.<b>polygon</b>([<i>geometry</i>])

If <i>geometry</i> is specified, sets the clipping polygon to the geometry and returns a new <i>clip</i> function. Otherwise returns the clipping polygon.

<a name="clipPoint" href="#clipPoint">#</a> clip.<b>clipPoint</b>([<i>clipPoint</i>])

Whether the projection should clip points. If <i>clipPoint</i> is false, the clip function only clips line and polygon geometries. If <i>clipPoint</i> is true, points outside the clipping polygon are not projected. Typically set to false when the projection covers the whole sphere, to make sure that all points —even those on the edge of the clipping polygon— get projected.

<a name="geoClip" href="#geoClip">#</a> d3.<b>geoClip</b>(<i>object</i>, <i>clip</i>) · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/clip/object.js)

Returns a copy of the GeoJSON *object*, clipped with the specified *clip* function. For example, to clip a feature collection to a polygon:

```js run=false
const clipped = geoClip(collection, geoClipPolygon(polygon));
```

The *clip* function can also be one of d3-geo’s, such as [geoClipCircle](https://d3js.org/d3-geo/projection#geoClipCircle). To clip to a circle that is not centered on [0°, 0°], use geoClipPolygon with a [geoCircle](https://d3js.org/d3-geo/shape#geoCircle).

Features keep their id and properties; the geometry of a feature that is outside of the clip region is null. Coordinates are in degrees, and lines are great arcs. The result is spherical, like the input: a polygon can cross the antimeridian or contain a pole.

<a name="geoIntersectArc" href="#geoIntersectArc">#</a> d3.<b>geoIntersectArc</b>(<i>arcs</i>) · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/intersect.js), [Examples](https://observablehq.com/@fil/spherical-intersection)

Given two spherical arcs [point0, point1] and [point2, point3], returns their intersection, or undefined if there is none. See “[Spherical Intersection](https://observablehq.com/@fil/spherical-intersection)”.

## Projections

New projections are introduced:

<a href="#geoPolyhedralVoronoi" name="geoPolyhedralVoronoi">#</a> d3.<b>geoPolyhedralVoronoi</b>([<i>parents</i>], [<i>polygons</i>], [<i>faceProjection</i>], [<i>faceFind</i>]) · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/polyhedral/voronoi.js), [Examples](https://observablehq.com/@fil/voronoi-projection)

Returns a polyhedral projection based on the *polygons*, arranged in a tree. 

The tree is specified by passing *parents*, an array of indices indicating the parent of each face. The root of the tree is the first face without a parent (with the array typically specifying -1).

*polygons* are a GeoJSON FeatureCollection of geoVoronoi cells, which should indicate the corresponding sites (see [d3-geo-voronoi](https://github.com/Fil/d3-geo-voronoi)). An optional [_faceProjection_](#geoPolyhedral) is passed to d3.geoPolyhedral() -- note that the gnomonic projection on the polygons’ sites is the only faceProjection that works in the general case; [d3.geoSnyderEqualArea](#geoSnyderEqualArea) works when the faces are regular polygons of the same size.

The .<b>parents</b>([<i>parents</i>]), .<b>polygons</b>([<i>polygons</i>]), .<b>faceProjection</b>([<i>faceProjection</i>]) set and read the corresponding options. Use <i>.faceFind(voronoi.find)</i> for faster results.

<a href="#geoCubic" name="geoCubic">#</a> d3.<b>geoCubic</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/cubic.js), [Examples](https://observablehq.com/@fil/cubic-projections)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/cubic-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/cubic.png"></picture>](https://observablehq.com/@fil/cubic-projections)

The cubic projection.

<a href="#geoDodecahedral" name="geoDodecahedral">#</a> d3.<b>geoDodecahedral</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/polyhedral/dodecahedral.js), [Examples](https://observablehq.com/@fil/dodecahedral-projection)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/dodecahedral-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/dodecahedral.png"></picture>](https://observablehq.com/@fil/dodecahedral-projection)

The pentagonal dodecahedral projection.

<a href="#geoRhombic" name="geoRhombic">#</a> d3.<b>geoRhombic</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/polyhedral/rhombic.js), [Examples](https://observablehq.com/@fil/rhombic)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/rhombic-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/rhombic.png"></picture>](https://observablehq.com/@fil/rhombic)

The rhombic dodecahedral projection.

<a href="#geoDeltoidal" name="geoDeltoidal">#</a> d3.<b>geoDeltoidal</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/polyhedral/deltoidal.js), [Examples](https://observablehq.com/@fil/deltoidal)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/deltoidal-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/deltoidal.png"></picture>](https://observablehq.com/@fil/deltoidal)

The deltoidal hexecontahedral projection.

<a href="#geoIcosahedral" name="geoIcosahedral">#</a> d3.<b>geoIcosahedral</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/icosahedral.js), [Examples](https://observablehq.com/@fil/icosahedral-projections)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/icosahedral-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/icosahedral.png"></picture>](https://observablehq.com/@fil/icosahedral-projections)

The icosahedral projection.

<a href="#geoIsea" name="geoIsea">#</a> d3.<b>geoIsea</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/isea.js), [Examples](https://observablehq.com/@toja/equal-area-polyhedral-globes)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/isea-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/isea.png"></picture>](https://observablehq.com/@toja/equal-area-polyhedral-globes)

The Icosahedral Snyder Equal Area (ISEA) projection: Snyder’s equal-area projection on the faces of the icosahedron, in the orientation of the ISEA discrete global grids. One corner is at 58.2825°N 11.25°E, and the North Pole is at the middle of an edge. Implemented by Torben Jansen.

<a href="#geoSnyderEqualArea" name="geoSnyderEqualArea">#</a> d3.<b>geoSnyderEqualArea</b>(<i>face</i>) · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/snyderEqualArea.js), [Examples](https://observablehq.com/@toja/equal-area-polyhedral-globes)

Snyder’s equal-area projection of one face of a regular polyhedron (John P. Snyder, “An Equal-Area Map Projection for Polyhedral Globes,” _Cartographica_ 29(1), 1992). Pass it as the *faceProjection* of a polyhedral projection to make it equal-area, for example:

```js run=false
const projection = geoDodecahedral().faceProjection(geoSnyderEqualArea);
```

<a href="#geoAirocean" name="geoAirocean">#</a> d3.<b>geoAirocean</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/airocean.js), [Examples](https://observablehq.com/@fil/airocean-projection)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/airocean-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/airocean.png"></picture>](https://observablehq.com/@fil/airocean-projection)

Buckminster Fuller’s Airocean projection (also known as “Dymaxion”), based on a very specific arrangement of the icosahedron which allows continuous continent shapes. Fuller’s triangle transformation, as formulated by Robert W. Gray (and implemented by Philippe Rivière), makes the projection almost equal-area.

<a href="#geoCahillKeyes" name="geoCahillKeyes">#</a> d3.<b>geoCahillKeyes</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/cahillKeyes.js), [Examples](https://observablehq.com/@d3/cahill-keyes)
<br><a href="#geoCahillKeyesRaw" name="geoCahillKeyesRaw">#</a> d3.<b>geoCahillKeyes</b>

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/cahillKeyes-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/cahillKeyes.png"></picture>](https://www.genekeyes.com/)

The Cahill-Keyes projection, designed by Gene Keyes (1975), is built on Bernard J. S. Cahill’s 1909 octant design. Implementation by Mary Jo Graça (2011), ported to D3 by Enrico Spinielli (2013).

<a href="#geoImago" name="geoImago">#</a> d3.<b>geoImago</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/imago.js), [Examples](https://observablehq.com/@fil/the-imago-projection)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/imago-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/imago.png"></picture>](https://kunimune.home.blog/2017/11/23/the-secrets-of-the-authagraph-revealed/)

The Imago projection, engineered by Justin Kunimune (2017), is inspired by Hajime Narukawa’s AuthaGraph design (1999).

<a href="#imago_k" name="imago_k">#</a> <i>imago</i>.<b>k</b>([<i>k</i>])

Exponent. Useful values include 0.59 (default, minimizes angular distortion of the continents), 0.68 (gives the closest approximation of the AuthaGraph) and 0.72 (prevents kinks in the graticule).

<a href="#imago_shift" name="imago_shift">#</a> <i>imago</i>.<b>shift</b>([<i>shift</i>])

Horizontal shift. Defaults to 1.16.

<a href="#geoCalm" name="geoCalm">#</a> d3.<b>geoCalm</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/calm.js), [Examples](https://map-projections.net/single-view/calm-projection)
<br><a href="#geoCalmRaw" name="geoCalmRaw">#</a> d3.<b>geoCalmRaw</b>(<i>shift</i>)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/calm-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/calm.png"></picture>](https://chemistzombie.github.io/2019/04/04/a-review-of-some-tetrahedral-projections.html)

CALM, the Conformal AuthaGraph-Like Map, designed by Farhan Adrian (2019): L. P. Lee’s conformal projection of the tetrahedron (1965), laid out like Hajime Narukawa’s AuthaGraph as a strip of four triangles that wraps around horizontally. The default aspect is that of Justin Kunimune’s map designer (latitude 77°, longitude 143°, central meridian −163°), which puts the vertices of the tetrahedron in the Arctic, Atlantic, Indian and South Pacific oceans.

<a href="#calm_shift" name="calm_shift">#</a> <i>calm</i>.<b>shift</b>([<i>shift</i>])

The horizontal position of the map, as a fraction of its width. Shifts that differ by 1 give the same map. Defaults to −0.072, the position of the CALM map on [map-projections.net](https://map-projections.net/single-view/calm-projection). At 0, the map is symmetric, with a face in the middle; 0.25, 0.5 and 0.75 are the other symmetric positions. Setting the shift also sets the [center](https://d3js.org/d3-geo/projection#projection_center), to keep the map centered on the translate point.

<a href="#geoTetrahedralLee" name="geoTetrahedralLee">#</a> d3.<b>geoTetrahedralLee</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/tetrahedralLee.js), [Examples](https://observablehq.com/@fil/lee-projection)
<br><a href="#geoLeeRaw" name="geoLeeRaw">#</a> d3.<b>geoLeeRaw</b>

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/tetrahedralLee-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/tetrahedralLee.png"></picture>](https://observablehq.com/@d3/lees-tetrahedral)

Lee’s tetrahedral conformal projection.

<a href="#tetrahedralLee_angle" name="tetrahedralLee_angle">#</a> Default <i>angle</i> is +30°, apex up (-30° for base up, apex down).

Default aspect uses _projection_.rotate([30, 180]) and has the North Pole at the triangle’s center -- use _projection_.rotate([-30, 0]) for the [South aspect](https://observablehq.com/@fil/lee-projection).

<a href="#geoCox" name="geoCox">#</a> d3.<b>geoCox</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/cox.js), [Examples](https://observablehq.com/@fil/cox-conformal-projection-in-a-triangle)
<br><a href="#geoCoxRaw" name="geoCoxRaw">#</a> d3.<b>geoCoxRaw</b>

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/cox-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/cox.png"></picture>](https://visionscarto.net/cox-conformal-projection)

The Cox conformal projection.

<a href="#geoComplexLog" name="geoComplexLog">#</a> d3.<b>geoComplexLog</b>([<i>planarProjectionRaw</i>[<i>, cutoffLatitude</i>]]) · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/complexLog.js), [Examples](https://observablehq.com/@fil/the-complex-logarithm-projection), [Demo](https://cgmi.github.io/complex-log-projection/)
<br><a href="#geoComplexLogRaw" name="geoComplexLogRaw">#</a> d3.<b>geoComplexLogRaw</b>([<i>planarProjectionRaw</i>])

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/complexLog-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/complexLog.png"></picture>](https://cgmi.github.io/complex-log-projection/)

Complex logarithmic view. This projection is based on the papers by Joachim Böttger et al.:

- [Detail‐In‐Context Visualization for Satellite Imagery (2008)](https://doi.org/10.1111/j.1467-8659.2008.01156.x)
- [Complex Logarithmic Views for Small Details in Large Contexts (2006)](https://doi.org/10.1109/TVCG.2006.126)

The specified raw projection *planarProjectionRaw* is used to project onto the complex plane on which the complex logarithm is applied.
Recommended are [azimuthal equal-area](https://github.com/d3/d3-geo#geoAzimuthalEqualAreaRaw) (default) or [azimuthal equidistant](https://github.com/d3/d3-geo#geoAzimuthalEquidistantRaw).

*cutoffLatitude* is the latitude relative to the projection center at which to cutoff/clip the projection, lower values result in more detail around the projection center. Value must be < 0 because complex log projects the origin to infinity.

<a href="#complexLog_planarProjectionRaw" name="complexLog_planarProjectionRaw">#</a> <i>complexLog</i>.<b>planarProjectionRaw</b>([<i>projectionRaw</i>])

If *projectionRaw* is specified, sets the planar raw projection. See above. If *projectionRaw* is not specified, returns the current planar raw projection.

<a href="#complexLog_cutoffLatitude" name="complexLog_cutoffLatitude">#</a> <i>complexLog</i>.<b>cutoffLatitude</b>([<i>latitude</i>])

If *latitude* is specified, sets the cutoff latitude. See above. If *latitude* is not specified, returns the current cutoff latitude.

## Updated projections

d3-geo-polygon adds polygon clipping to the polyhedral and interrupted projections from [d3-geo-projection](https://github.com/d3/d3-geo-projection). Thus, it supersedes the following symbols:

<a href="#geoPolyhedral" name="geoPolyhedral">#</a> d3.<b>geoPolyhedral</b>(<i>tree</i>, <i>face</i>) · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/polyhedral/index.js), [Examples](https://observablehq.com/@fil/polyhedral-projections-with-d3-geo-polygon)

Defines a new polyhedral projection. The *tree* is a spanning tree of polygon face nodes; each *node* is assigned a *node*.transform matrix. The *face* function returns the appropriate *node* for a given *lambda* and *phi* in radians.

Polyhedral projections’ default **clipPoint** depends on whether the clipping polygon covers the whole sphere. When the polygon’s area is almost complete (larger than 4π minus .1 steradian), clipPoint is set to false, and all point geometries are displayed, even if they (technically) fall outside the clipping polygon. For smaller polygons, clipPoint defaults to true, thus hiding points outside the clipping region.

<a href="#geoPolyhedral_tree" name="geoPolyhedral_tree">#</a> <i>polyhedral</i>.<b>tree</b>() returns the spanning tree of the polyhedron, from which one can infer the faces’ centers, polygons, shared edges etc.

<a href="#geoPolyhedralButterfly" name="geoPolyhedralButterfly">#</a> d3.<b>geoPolyhedralButterfly</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/polyhedral/butterfly.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/polyhedralButterfly-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/polyhedralButterfly.png"></picture>](https://observablehq.com/@d3/polyhedral-gnomonic)

The gnomonic butterfly projection.

<a href="#geoPolyhedralCollignon" name="geoPolyhedralCollignon">#</a> d3.<b>geoPolyhedralCollignon</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/polyhedral/collignon.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/polyhedralCollignon-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/polyhedralCollignon.png"></picture>](https://www.jasondavies.com/maps/collignon-butterfly/)

The Collignon butterfly projection.

<a href="#geoPolyhedralWaterman" name="geoPolyhedralWaterman">#</a> d3.<b>geoPolyhedralWaterman</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/polyhedral/waterman.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/polyhedralWaterman-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/polyhedralWaterman.png"></picture>](https://www.jasondavies.com/maps/waterman-butterfly/)

A butterfly projection inspired by Steve Waterman’s design.

<a href="#geoBerghaus" name="geoBerghaus">#</a> d3.<b>geoBerghaus</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/berghaus-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/berghaus.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

The Berghaus projection.

<a href="#geoGingery" name="geoGingery">#</a> d3.<b>geoGingery</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/gingery-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/gingery.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

The Gingery projection.

<a href="#geoHealpix" name="geoHealpix">#</a> d3.<b>geoHealpix</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/healpix-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/healpix.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

The HEALPix projection.

<a href="#geoInterruptedBoggs" name="geoInterruptedBoggs">#</a> d3.<b>geoInterruptedBoggs</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/interruptedBoggs-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/interruptedBoggs.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

Bogg’s interrupted eumorphic projection.

<a href="#geoInterruptedHomolosine" name="geoInterruptedHomolosine">#</a> d3.<b>geoInterruptedHomolosine</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/interruptedHomolosine-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/interruptedHomolosine.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

Goode’s interrupted homolosine projection.

<a href="#geoInterruptedMollweide" name="geoInterruptedMollweide">#</a> d3.<b>geoInterruptedMollweide</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/interruptedMollweide-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/interruptedMollweide.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

Goode’s interrupted Mollweide projection.

<a href="#geoInterruptedMollweideHemispheres" name="geoInterruptedMollweideHemispheres">#</a> d3.<b>geoInterruptedMollweideHemispheres</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/interruptedMollweideHemispheres-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/interruptedMollweideHemispheres.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

The Mollweide projection interrupted into two (equal-area) hemispheres.

<a href="#geoInterruptedSinuMollweide" name="geoInterruptedSinuMollweide">#</a> d3.<b>geoInterruptedSinuMollweide</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/interruptedSinuMollweide-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/interruptedSinuMollweide.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

Alan K. Philbrick’s interrupted sinu-Mollweide projection.

<a href="#geoInterruptedSinusoidal" name="geoInterruptedSinusoidal">#</a> d3.<b>geoInterruptedSinusoidal</b> · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/interruptedSinusoidal-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/interruptedSinusoidal.png"></picture>](https://observablehq.com/@d3/interrupted-clipped)

An interrupted sinusoidal projection with asymmetrical lobe boundaries.

<a href="#geoTwoPointEquidistant" name="geoTwoPointEquidistant">#</a> d3.<b>geoTwoPointEquidistant</b>(point0, point1) · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js), [Examples](https://observablehq.com/@d3/two-point-equidistant)

The two-point equidistant projection, displaying 99.9996% of the sphere thanks to polygon clipping.

<a href="#geoTwoPointEquidistantUsa" name="geoTwoPointEquidistantUsa">#</a> d3.<b>geoTwoPointEquidistantUsa</b>() · [Source](https://github.com/d3/d3-geo-polygon/blob/main/src/reclip.js), [Examples](https://observablehq.com/@d3/two-point-equidistant)

[<picture><source media="(prefers-color-scheme: dark)" srcset="https://d3.github.io/d3-geo-polygon/snapshots/twoPointEquidistantUsa-dark.png"><img width="480" alt="world map" src="https://d3.github.io/d3-geo-polygon/snapshots/twoPointEquidistantUsa.png"></picture>](https://observablehq.com/@d3/two-point-equidistant)

The two-point equidistant projection with points [-158°, 21.5°] and [-77°, 39°], approximately representing Honolulu, HI and Washington, D.C.

*Note:* These re-clipped projections are not supported in the legacy UMD bundle.
