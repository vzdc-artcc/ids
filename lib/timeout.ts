/**
 * The signal for every request to another service.
 * Requests that wait for a stalled service hold on to their memory until it answers.
 */
export const requestTimeout = () => AbortSignal.timeout(10 * 1000);
