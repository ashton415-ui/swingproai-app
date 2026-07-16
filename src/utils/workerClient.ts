// Typed client for the swing/drill analysis worker.
// EXPO_PUBLIC_WORKER_URL must point at the real hosted analysis service.
// There is intentionally no fallback host (no ngrok/localhost/Edge Function) —
// when it's missing, callers must treat the swing as pending, not fabricate a result.

export type SwingWorkerPayload = {
  swingId: string;
  storagePath: string;
  equipmentContext:
    | {
        make: string;
        model: string;
        club_type: unknown;
        shaft_flex: string | null;
        loft: number | null;
      }
    | { club_type: unknown };
  slope: number | null;
};

export type DrillWorkerPayload = {
  drillId: unknown;
  userId: string;
  storagePath: string;
};

export type WorkerPayload = SwingWorkerPayload | DrillWorkerPayload;

export class WorkerNotConfiguredError extends Error {
  constructor() {
    super('Analysis worker URL is not configured.');
    this.name = 'WorkerNotConfiguredError';
  }
}

export class WorkerRequestError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'WorkerRequestError';
    this.status = status;
  }
}

function joinWorkerPath(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

const WORKER_TIMEOUT_MS = 30000;

export async function callAnalysisWorker(payload: WorkerPayload): Promise<void> {
  const workerUrl = process.env.EXPO_PUBLIC_WORKER_URL;
  if (!workerUrl) {
    throw new WorkerNotConfiguredError();
  }

  const url = joinWorkerPath(workerUrl, 'analyze');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), WORKER_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new WorkerRequestError('Analysis worker request timed out.');
    }
    throw new WorkerRequestError('Analysis worker is unreachable.');
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new WorkerRequestError(`Analysis worker returned status ${response.status}`, response.status);
  }
}
