export const puppyHeight = 38;
export const boardWidth = 320;
export const floorY = 397;
export const platform = { x: 160, width: 144 };

export function puppyWidthAt(layer) {
  return 28 + 76 * Math.pow(.87, layer);
}

export function supportsTower(stack) {
  let massX = 0;
  for (let index = stack.length - 1; index >= 0; index--) {
    const puppy = stack[index];
    const support = index === 0 ? platform : { x: stack[index - 1].x, width: puppyWidthAt(index - 1) };
    const halfWidth = puppyWidthAt(index) / 2;
    const left = Math.max(puppy.x - halfWidth, support.x - support.width / 2);
    const right = Math.min(puppy.x + halfWidth, support.x + support.width / 2);
    massX += puppy.x;
    const center = massX / (stack.length - index);
    if (center < left + 3 || center > right - 3) return false;
  }
  return true;
}
