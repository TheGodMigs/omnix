'use client';

import { useEffect, useRef } from 'react';
import { createWorkerClient, type WorkerClient } from './client';

/**
 * Starts the worker on mount (so its code is fetched while online — tools keep working
 * offline after the page has loaded) and stops it on unmount.
 */
export function useWorker(create: () => Worker): () => WorkerClient {
  const client = useRef<WorkerClient | null>(null);
  const factory = useRef(create);

  useEffect(() => {
    client.current = createWorkerClient(factory.current());
    return () => {
      client.current?.terminate();
      client.current = null;
    };
  }, []);

  return () => {
    if (!client.current) client.current = createWorkerClient(factory.current());
    return client.current;
  };
}
