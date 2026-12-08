export function normalize(cells) {
  const left = Math.min(...cells.map(([x]) => x));
  const top = Math.min(...cells.map(([, y]) => y));
  return cells.map(([x, y]) => [x - left, y - top]).sort(([ax, ay], [bx, by]) => ay - by || ax - bx);
}

export function rotate(cells) {
  return normalize(cells.map(([x, y]) => [-y, x]));
}

export function canPlace(cells, x, y, side, filled) {
  return cells.every(([dx, dy]) => {
    const column = x + dx;
    const row = y + dy;
    return column >= 0 && column < side && row >= 0 && row < side && !filled.has(row * side + column);
  });
}

export function createFridge(level, random = Math.random) {
  const side = Math.min(6, 4 + Math.floor((level - 1) / 2));
  const unfilled = new Set(Array.from({ length: side ** 2 }, (_, index) => index));
  const pieces = [];
  while (unfilled.size) {
    const start = unfilled.values().next().value;
    const region = [start];
    const desired = 2 + Math.floor(random() * (level > 1 ? 3 : 2));
    unfilled.delete(start);
    while (region.length < desired) {
      const adjacent = new Set();
      for (const index of region) {
        const x = index % side;
        const y = Math.floor(index / side);
        if (x > 0 && unfilled.has(index - 1)) adjacent.add(index - 1);
        if (x < side - 1 && unfilled.has(index + 1)) adjacent.add(index + 1);
        if (y > 0 && unfilled.has(index - side)) adjacent.add(index - side);
        if (y < side - 1 && unfilled.has(index + side)) adjacent.add(index + side);
      }
      const options = [...adjacent];
      if (options.length === 0) break;
      const next = options[Math.floor(random() * options.length)];
      region.push(next);
      unfilled.delete(next);
    }
    let cells = normalize(region.map((index) => [index % side, Math.floor(index / side)]));
    const turns = Math.floor(random() * 4);
    for (let index = 0; index < turns; index++) cells = rotate(cells);
    pieces.push({ id: pieces.length, cells });
  }
  for (let index = pieces.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [pieces[index], pieces[other]] = [pieces[other], pieces[index]];
  }
  return { side, pieces };
}
