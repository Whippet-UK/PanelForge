let queueTail: Promise<void> = Promise.resolve();
let queuedCount = 0;
let activeTask: string | null = null;
let activeSince: string | null = null;

/** Serialises AudioDeck CPU-heavy generation and export work. Telemetry is real scheduler state, not estimated progress. */
export function enqueueAudioDeckTask<T>(label: string, task: () => Promise<T>): Promise<T> {
  queuedCount += 1;
  const run = async (): Promise<T> => {
    queuedCount = Math.max(0, queuedCount - 1);
    activeTask = label;
    activeSince = new Date().toISOString();
    try { return await task(); }
    finally { activeTask = null; activeSince = null; }
  };
  const result = queueTail.then(run, run);
  queueTail = result.then(() => undefined, () => undefined);
  return result;
}

export function getAudioDeckSchedulerStatus() {
  return { activeTask, activeSince, queuedTasks: queuedCount, concurrency: 1, policy: 'serial-cpu-work' as const };
}
