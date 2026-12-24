import {createRemoteJWKSet, errors, jwtVerify} from "jose";
import {USER_AGENT} from "@/lib/userAgent";

// vATIS signs its updates (https://vatis.app/docs/client/atis-configuration/general.html). The signature proves that vATIS
// sent an update, but not which controller did, and it doesn't cover the content.

const JWKS_URL = process.env.VATIS_JWKS_URL || 'https://hub.vatis.app/.well-known/jwks.json';
// The times in the token come from the clock of the controller's computer.
const CLOCK_TOLERANCE_SECONDS = 5 * 60;

const getKey = createRemoteJWKSet(new URL(JWKS_URL), {
    // Kept until a token names another key, so that ATISs still work while vATIS's own server is down.
    cacheMaxAge: Infinity,
    timeoutDuration: 5 * 1000,
    headers: {'User-Agent': USER_AGENT},
});

/** Without this, updates that fail the check are only logged. */
export const isVatisSignatureRequired = () => process.env.VATIS_REQUIRE_SIGNATURE === 'true';

/** Checks the token of an update from vATIS. Returns what is wrong with it, or null if vATIS signed it. */
export const getVatisSignatureProblem = async (request: Request): Promise<string | null> => {
    const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return 'no token';

    try {
        await jwtVerify(token, getKey, {
            issuer: 'vatis.app',
            audience: 'vatis.app',
            algorithms: ['RS256'],
            requiredClaims: ['exp'],
            clockTolerance: CLOCK_TOLERANCE_SECONDS,
        });
        return null;
    } catch (error) {
        if (error instanceof errors.JOSEError) return error.message;
        console.error('Could not load the keys of vATIS:', error);
        return 'the keys of vATIS could not be loaded';
    }
}
