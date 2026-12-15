/**
 * Shares one result between everyone who asks for it within `ttl` milliseconds, including while it is still loading.
 * For data that is the same for every controller, so that each open tab does not load its own copy into memory.
 */
export const shareRequest = <T>(request: () => Promise<T>, ttl: number): (() => Promise<T>) => {
    let shared: { result: Promise<T>, expiresAt: number } | undefined;

    return () => {
        if (!shared || shared.expiresAt <= Date.now()) {
            const current = {result: request(), expiresAt: Infinity};
            shared = current;
            current.result.then(
                () => {
                    current.expiresAt = Date.now() + ttl;
                },
                () => {
                    // Let the next caller try again.
                    if (shared === current) shared = undefined;
                },
            );
        }
        return shared.result;
    };
}
