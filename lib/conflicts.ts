import type {ConflictAlert} from "@/types/conflict-probing";

/** Like "4m", or "NOW" for aircraft that are already too close. */
export const getTimeToConflict = ({conflict_time_minutes_ahead: minutes}: Pick<ConflictAlert, 'conflict_time_minutes_ahead'>) =>
    minutes < 0.005 ? 'NOW' : `${Math.max(1, Math.round(minutes))}m`;

export const getConflictColor = ({conflict_level}: Pick<ConflictAlert, 'conflict_level'>) =>
    conflict_level === 'RED' ? '#ff4444' : 'orange';

/** One point for each pair of aircraft that will be too close. Those that already are need none, as they are there. */
export const getConflictPoints = (alerts: ConflictAlert[]) => {
    const byCallsign = new Map(alerts.map((aircraft) => [aircraft.callsign, aircraft]));

    return alerts.flatMap((aircraft) => {
        const {callsign, conflicting_callsign, conflict_level, track} = aircraft;
        const other = byCallsign.get(conflicting_callsign);
        // An aircraft has only its most urgent conflict, so the other one can be in conflict with a third one.
        const isMutual = other?.conflicting_callsign === callsign;
        if (getTimeToConflict(aircraft) === 'NOW' || (isMutual && callsign > conflicting_callsign)) return [];

        const ends = [track, ...(isMutual ? [other.track] : [])].map((points) => points[points.length - 1]);

        return [{
            key: `${callsign}-${conflicting_callsign}`,
            conflict_level,
            longitude: ends.reduce((sum, [longitude]) => sum + longitude, 0) / ends.length,
            latitude: ends.reduce((sum, [, latitude]) => sum + latitude, 0) / ends.length,
        }];
    });
}
