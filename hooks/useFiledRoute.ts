'use client';
import {fetchRouteFixes} from "@/actions/conflictProbing";
import {useDebounced} from "@/hooks/useDebounced";
import {useServerQuery} from "@/hooks/useServerQuery";
import {addCrossedFixes, hasAirway, parseFiledRoute} from "@/lib/restrictions";

/**
 * A typed route with the fixes that it crosses on airways. Conflict probing knows these, because it keeps the FAA data up
 * to date. While it loads, or if it failed, the route only has what was filed.
 */
export function useFiledRoute(text: string) {
    const filed = parseFiledRoute(text);
    const key = filed.join(' ');
    const debouncedKey = useDebounced(key);
    const isCurrent = key === debouncedKey;

    const {data, failed} = useServerQuery(`route-fixes-${debouncedKey}`, () => fetchRouteFixes(debouncedKey), {
        enabled: isCurrent && hasAirway(filed),
    });
    const fixes = isCurrent ? data : undefined;

    return {
        route: addCrossedFixes(filed, fixes ?? []),
        loading: hasAirway(filed) && !fixes && !(isCurrent && failed),
        failed: hasAirway(filed) && isCurrent && failed,
    };
}
