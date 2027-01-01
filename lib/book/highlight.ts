/** A rectangle as fractions of the page: x, y, width, height. */
export type Rect = [number, number, number, number];

/** Turns a drag into highlight bars that follow the printed lines, like a marker pen. */
export function snapToLines(lines: Rect[], from: [number, number], to: [number, number]): Rect[] {
  const [start, end] = from[1] <= to[1] ? [from, to] : [to, from];
  const hit = lines
    .filter(([, y, , h]) => y + h >= start[1] && y <= end[1])
    .sort((a, b) => a[1] - b[1]);
  return hit.flatMap(([x, y, w, h], i) => {
    let left = x;
    let right = x + w;
    if (hit.length === 1) {
      left = Math.max(x, Math.min(from[0], to[0]));
      right = Math.min(right, Math.max(from[0], to[0]));
    } else if (i === 0) {
      left = Math.max(x, Math.min(start[0], right));
    } else if (i === hit.length - 1) {
      right = Math.min(right, Math.max(end[0], x));
    }
    return right - left > 0.005 ? [[left, y, right - left, h] as Rect] : [];
  });
}

export function contains(rects: Rect[], [px, py]: [number, number]): boolean {
  return rects.some(([x, y, w, h]) => px >= x && px <= x + w && py >= y && py <= y + h);
}

export function overlaps(a: Rect[], b: Rect[]): boolean {
  return a.some(([x, y, w, h]) => b.some(([x2, y2, w2, h2]) => x < x2 + w2 && x2 < x + w && y < y2 + h2 && y2 < y + h));
}
