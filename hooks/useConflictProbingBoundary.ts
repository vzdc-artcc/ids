import {fetchConflictProbingBoundary} from "@/actions/conflictProbing";
import {useServerQuery} from "@/hooks/useServerQuery";

/** The area that is probed. `settled` is true once it is loaded or failed to, as maps can do without it. */
export function useConflictProbingBoundary() {
    // It only changes with the FAA cycle. This is to get it after the service was down.
    const {data: boundary, failed} = useServerQuery('conflict-probing-boundary', fetchConflictProbingBoundary, {interval: 5 * 60 * 1000});

    return {boundary, settled: !!boundary || failed};
}
