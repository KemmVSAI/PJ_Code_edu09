/** Share one /screen response across a burst of additions in the same workspace. */
export function createScreeningBatch<T>(
  send: (session: string, ids: string[]) => Promise<T>,
) {
  const queues = new Map<string, { ids: string[]; response: Promise<T> }>();
  return (session: string, id: string) => {
    let batch = queues.get(session);
    if (!batch) {
      const ids: string[] = [];
      const response = new Promise<T>((resolve) => {
        setTimeout(() => {
          if (queues.get(session)?.ids === ids) queues.delete(session);
          resolve(send(session, ids));
        }, 400);
      });
      batch = { ids, response };
      queues.set(session, batch);
    }
    if (!batch.ids.includes(id)) batch.ids.push(id);
    if (batch.ids.length === 10) queues.delete(session);
    return batch.response;
  };
}
