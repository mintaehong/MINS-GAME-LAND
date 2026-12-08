function sideOf(point, start, end) {
  return (end.x - start.x) * (point.y - start.y) - (end.y - start.y) * (point.x - start.x);
}

export function areaOf(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    const next = points[(i + 1) % points.length];
    area += point.x * next.y - point.y * next.x;
  }
  return Math.abs(area / 2);
}

export function slicePolygon(points, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length < 45) return null;

  const halves = [[], []];
  const crossings = [];
  for (let index = 0; index < points.length; index++) {
    const a = points[index];
    const b = points[(index + 1) % points.length];
    const sideA = sideOf(a, start, end);
    const sideB = sideOf(b, start, end);
    if (sideA >= 0) halves[0].push(a);
    if (sideA <= 0) halves[1].push(a);
    if (Math.abs(sideA) < .000001) crossings.push(a);
    if ((sideA > 0 && sideB < 0) || (sideA < 0 && sideB > 0)) {
      const fraction = sideA / (sideA - sideB);
      const hit = { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
      crossings.push(hit);
      halves[0].push(hit);
      halves[1].push(hit);
    }
  }
  const distances = crossings.map((point) => ((point.x - start.x) * dx + (point.y - start.y) * dy) / length);
  // Allow the finger to start or finish just inside the outline.
  if (distances.length < 2 || Math.min(...distances) < -16 || Math.max(...distances) > length + 16) return null;
  const leftArea = areaOf(halves[0]);
  const rightArea = areaOf(halves[1]);
  if (Math.min(leftArea, rightArea) < 1) return null;
  const ratio = 100 * leftArea / (leftArea + rightArea);
  return { halves, ratio, score: Math.max(0, Math.round(100 - Math.abs(ratio - 50) * 2)) };
}
