import {abs} from "./math.js";

export default function pointEqual(a, b) {
  return a && b && a[0] === b[0] && a[1] === b[1];
}

// Are a and b at the same place, up to rounding?
export function pointNear(a, b) {
  return abs(a[0] - b[0]) < 1e-12 && abs(a[1] - b[1]) < 1e-12;
}
