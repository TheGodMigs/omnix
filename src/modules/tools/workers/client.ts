/**
 * Promise wrapper around a dedicated Web Worker. Requests carry ids so several can be
 * in flight; ArrayBuffers are transferred, not copied.
 */
export type WorkerRequest<T extends string = string, P = unknown> = {
  id: number;
  type: T;
  payload: P;
};
export type WorkerResponse<R = unknown> =
  { id: number; ok: true; result: R } | { id: number; ok: false; error: string };

export function createWorkerClient(worker: Worker) {
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
    const entry = pending.get(event.data.id);
    if (!entry) return;
    pending.delete(event.data.id);
    if (event.data.ok) entry.resolve(event.data.result);
    else entry.reject(new Error(event.data.error));
  });
  worker.addEventListener('error', (event) => {
    for (const entry of pending.values()) entry.reject(new Error(event.message || 'Worker failed'));
    pending.clear();
  });

  return {
    call<R>(type: string, payload: unknown, transfer: Transferable[] = []): Promise<R> {
      const id = nextId++;
      return new Promise<R>((resolve, reject) => {
        pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
        worker.postMessage({ id, type, payload } satisfies WorkerRequest, transfer);
      });
    },
    terminate() {
      worker.terminate();
      for (const entry of pending.values()) entry.reject(new Error('Worker stopped'));
      pending.clear();
    },
  };
}

export type WorkerClient = ReturnType<typeof createWorkerClient>;

/** Runs handlers inside a worker and replies in the protocol above. */
export function serveWorker(handlers: Record<string, (payload: never) => Promise<unknown>>) {
  self.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
    const { id, type, payload } = event.data;
    const handler = handlers[type];
    try {
      if (!handler) throw new Error(`Unknown request: ${type}`);
      const result = await handler(payload as never);
      const transfer = collectTransferables(result);
      (self as unknown as Worker).postMessage(
        { id, ok: true, result } satisfies WorkerResponse,
        transfer,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Processing failed';
      (self as unknown as Worker).postMessage({
        id,
        ok: false,
        error: message,
      } satisfies WorkerResponse);
    }
  });
}

function collectTransferables(value: unknown, out: Transferable[] = []): Transferable[] {
  if (value instanceof ArrayBuffer) out.push(value);
  else if (ArrayBuffer.isView(value) && value.buffer instanceof ArrayBuffer) out.push(value.buffer);
  else if (Array.isArray(value)) for (const v of value) collectTransferables(v, out);
  else if (value && typeof value === 'object' && !(value instanceof Blob)) {
    for (const v of Object.values(value)) collectTransferables(v, out);
  }
  return [...new Set(out)];
}
