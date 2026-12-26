/** How long a web scan is likely to take, in minutes. A guess from its limits, until a real run says better. */
export function webMinutes(depth: 'quick' | 'full' | 'omega', o: { ai: boolean; known: boolean; local: boolean; people: number }): [number, number] {
  const more = o.people ? 1 + o.people * 0.25 : 1
  // A site that is not on this Mac is asked more slowly, to be gentle with it.
  const far = o.local ? 1 : 2
  let [lo, hi] = depth === 'quick' ? [1, 3] : [3, 8]
  lo *= more * far
  hi *= more * far
  if (depth === 'omega') [lo, hi] = [lo + 8, hi + 25]
  else if (o.ai) [lo, hi] = depth === 'quick' ? [lo + 2, hi + 6] : [lo + 3, hi + 10]
  if (o.known) [lo, hi] = [lo + 2, hi + 8]
  return [Math.max(1, Math.round(lo)), Math.round(hi)]
}

export const webEstimate = (depth: 'quick' | 'full' | 'omega', o: Parameters<typeof webMinutes>[1], lastMs?: number): string => {
  if (lastMs && lastMs > 0) return `Last time on this site: ${Math.max(1, Math.round(lastMs / 60_000))} min`
  const [lo, hi] = webMinutes(depth, o)
  return `About ${lo} to ${hi} min`
}
