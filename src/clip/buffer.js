export default function() {
  let lines = [];
  let line;
  return {
    point(x, y, i, t) {
      const point = [x, y];
      // when called by clipPolygon, store index and t
      if (arguments.length > 2) { point.index = i; point.t = t; }
      line.push(point);
    },
    lineStart: () => lines.push(line = []),
    lineEnd() {},
    result() {
      const result = lines;
      lines = [];
      line = null;
      return result;
    }
  };
}
