import {DefaultRadarConsolidation, Radar, RadarConsolidation, RadarSector} from "@/generated/prisma/client";
import type {PublicUser} from "@/lib/publicUser";

export type Consolidation = RadarConsolidation & {
    primarySector: RadarSectorWithRadar;
    secondarySectors: RadarSectorWithRadar[];
    user: PublicUser;
}

export type RadarSectorWithRadar = RadarSector & {
    radar: Radar;
}

export type DefaultRadarConsolidationWithSectors = DefaultRadarConsolidation & {
    primarySector: RadarSectorWithRadar;
    secondarySectors: RadarSectorWithRadar[];
}