import { PHASE_PRODUCTION_BUILD } from "next/constants";

export const BUILD_WAITS_MS = [300, 900, 2700] as const;
export const VISIT_WAITS_MS = [300] as const;

function waits(): readonly number[] {
  return process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD ? BUILD_WAITS_MS : VISIT_WAITS_MS;
}

function mayPass(status: number): boolean {
  return status === 429 || status >= 500;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}

export function retryingFetch(base: typeof fetch = (input, init) => fetch(input, init)): typeof fetch {
  return async (input, init) => {
    const signal = init?.signal ?? new AbortController().signal;
    const attempt = () => base(input, { ...init, signal });
    for (const ms of waits()) {
      try {
        const response = await attempt();
        if (!mayPass(response.status)) return response;
        await response.arrayBuffer();
      } catch (error) {
        if (signal.aborted) throw error;
      }
      await wait(ms, signal);
    }
    return attempt();
  };
}
