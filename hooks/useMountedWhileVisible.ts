import {useEffect, useState} from "react";

/**
 * False on the first render and while the component is hidden by an <Activity>.
 * For third-party components that cannot be shown again once their effects were cleaned up.
 */
export function useMountedWhileVisible(): boolean {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        // Effects are the only signal for being shown or hidden by an <Activity>.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMounted(true);
        return () => setMounted(false);
    }, []);

    return mounted;
}
