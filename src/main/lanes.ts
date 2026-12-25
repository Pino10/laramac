/**
 * Runs updates side by side without letting them step on each other. Things that share something
 * (Homebrew's lock, one runtime, a database) wait for each other in one lane; lanes run together.
 * Sites come last, two at a time, because their packages are installed with the new tools.
 */
export function laneOf(id: string): string {
  if (/^(brew|db):/.test(id)) return 'services'
  if (/^php:|^tool:(composer|phpmyadmin)$/.test(id)) return 'php'
  if (/^(node|runtime):/.test(id)) return 'runtimes'
  return id
}

export function planLanes(ids: string[]): { first: string[][]; sites: string[] } {
  const lanes = new Map<string, string[]>()
  for (const id of ids) if (!id.startsWith('site:')) lanes.set(laneOf(id), [...(lanes.get(laneOf(id)) ?? []), id])
  return { first: [...lanes.values()], sites: ids.filter((i) => i.startsWith('site:')) }
}

async function pool<T>(items: T[], size: number, work: (x: T) => Promise<void>): Promise<void> {
  const queue = [...items]
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    for (let x = queue.shift(); x !== undefined; x = queue.shift()) await work(x)
  }))
}

/** `work` must not throw: it records its own failures, so one bad update never stops the others. */
export async function runLanes(ids: string[], work: (id: string) => Promise<void>, atOnce = 4): Promise<void> {
  const { first, sites } = planLanes(ids)
  await pool(first, atOnce, async (lane) => {
    for (const id of lane) await work(id)
  })
  await pool(sites, 2, work)
}
