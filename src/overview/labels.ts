// Placing the dots' name labels so they don't overlap: a classic chart
// problem. Several zkVMs sit close together (128 bits, 200–300 KiB), so a
// label can't always go right next to its dot.
//
// A greedy approach: for each dot in turn, try a few spots around it
// (right, left, above, below) and take the first that doesn't collide with
// any dot or any label placed so far. If none is free, stack the label
// further up or down and draw a thin leader line to its dot.

export type Point = { id: string; x: number; y: number; label: string }
export type Placed = {
  id: string
  /** Top-left corner and size of the label's box. */
  x: number
  y: number
  width: number
  height: number
  /** Where the leader line starts, if the label sits away from its dot. */
  leader: { x: number; y: number } | null
}
export type Box = { x: number; y: number; width: number; height: number }

const FONT_PX = 11
const LINE = 14
const GAP = 7 // between a dot's center and its label

/** An estimate; good enough to avoid overlaps without measuring the DOM. */
export const textWidth = (text: string, fontPx = FONT_PX) => text.length * fontPx * 0.62

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** `obstacles`: other text already on the chart, e.g. the target lines' labels. */
export function placeLabels(points: Point[], bounds: Box, dotRadius: number, obstacles: Box[] = []): Placed[] {
  // Every dot is an obstacle, including the ones whose labels come later.
  const taken: Box[] = obstacles.concat(
    points.map((p) => ({
      x: p.x - dotRadius,
      y: p.y - dotRadius,
      width: dotRadius * 2,
      height: dotRadius * 2,
    })),
  )
  const inside = (b: Box) =>
    b.x >= bounds.x &&
    b.y >= bounds.y &&
    b.x + b.width <= bounds.x + bounds.width &&
    b.y + b.height <= bounds.y + bounds.height
  const free = (b: Box) => inside(b) && !taken.some((t) => overlaps(b, t))

  // Left to right, so the crowded cluster is handled in reading order.
  return [...points]
    .sort((a, b) => a.x - b.x)
    .map((p) => {
      const width = textWidth(p.label)
      const height = LINE
      const near: Box[] = [
        { x: p.x + GAP, y: p.y - height / 2, width, height }, // right
        { x: p.x - GAP - width, y: p.y - height / 2, width, height }, // left
        { x: p.x - width / 2, y: p.y - GAP - height, width, height }, // above
        { x: p.x - width / 2, y: p.y + GAP, width, height }, // below
      ]
      // Then further away, alternating up and down, with a leader line.
      const far: Box[] = []
      for (let step = 1; step <= 6; step++) {
        far.push({ x: p.x - width / 2, y: p.y - GAP - height - step * LINE, width, height })
        far.push({ x: p.x - width / 2, y: p.y + GAP + step * LINE, width, height })
      }
      const box = near.find(free) ?? far.find(free) ?? near[0]
      taken.push(box)
      const isNear = near.includes(box)
      return {
        id: p.id,
        ...box,
        leader: isNear ? null : { x: p.x, y: box.y > p.y ? p.y + dotRadius : p.y - dotRadius },
      }
    })
}
