'use server';

import {readFile} from 'fs/promises';
import {join} from 'path';
import {parseCSVLine} from "@/lib/csv";
import type {AircraftType} from "@/types";

const MAX_RESULTS = 50;

const ENGINE_TYPES: Record<string, string> = {
    E: 'ELECTRIC',
    J: 'JET',
    P: 'PISTON',
    R: 'ROCKET',
    T: 'TURBOPROP',
};

const WEIGHTS: Record<string, string> = {
    S: 'SMALL',
    'S+': 'SMALL+',
    L: 'LARGE',
    H: 'HEAVY',
    J: 'SUPER',
};

const describeEngines = (count: string, type: string, aircraftClass: string) => {
    if (!type) return '';
    // "C" is for two engines that drive one propeller.
    const number = count === 'C' ? '2 COUPLED' : count;
    return `${number} ${type === 'T' && aircraftClass === 'Helicopter' ? 'TURBOSHAFT' : ENGINE_TYPES[type]}`;
}

let aircraftTypes: Promise<AircraftType[]> | undefined;

const loadAircraftTypes = () => aircraftTypes ??= readAircraftTypes().catch((error) => {
    aircraftTypes = undefined;
    throw error;
});

// From Appendix A of FAA Order JO 7360.1K, Aircraft Type Designators.
const readAircraftTypes = async (): Promise<AircraftType[]> => {
    const csv = await readFile(join(process.cwd(), 'aircraft', 'aircraft.csv'), 'utf-8');

    return csv.trim().split(/\r?\n/).slice(1).map((line) => {
        const [designator, aircraftClass, engineCount, engineType, weight, icaoWake, cwt, srs, lahso, singlePilot, models] = parseCSVLine(line);
        return {
            designator,
            aircraftClass,
            engines: describeEngines(engineCount, engineType, aircraftClass),
            weight: WEIGHTS[weight] ?? '',
            cwt,
            icaoWake,
            srs,
            lahso,
            singlePilotMilitaryJet: singlePilot === 't',
            models: models.split('|'),
        };
    });
}

// So that "crj900" finds the CRJ-900.
const normalize = (text: string) => text.toUpperCase().replaceAll('-', '');

/** Null if there is no aircraft with this designator. */
export const getAircraftType = async (designator: string): Promise<AircraftType | null> =>
    (await loadAircraftTypes()).find((aircraft) => aircraft.designator === designator) ?? null;

/**
 * Finds aircraft by designator ("B738") or by words of the name ("caravan", "boeing 757").
 * Designators that match come first. A model that matches is moved to the start of its list.
 */
export const searchAircraftTypes = async (query: string): Promise<{ results: AircraftType[], total: number }> => {
    const search = normalize(query.trim());
    if (!search) return {results: [], total: 0};

    const words = search.split(/\s+/);
    const matchesName = (model: string) => words.every((word) => normalize(model).includes(word));

    const matches = (await loadAircraftTypes()).flatMap((aircraft) => {
        if (aircraft.designator === search) return [{rank: 0, aircraft}];
        if (aircraft.designator.startsWith(search)) return [{rank: 1, aircraft}];

        const model = aircraft.models.find(matchesName);
        if (!model) return [];
        return [{rank: 2, aircraft: {...aircraft, models: [model, ...aircraft.models.filter((m) => m !== model)]}}];
    }).sort((a, b) => a.rank - b.rank);

    return {results: matches.slice(0, MAX_RESULTS).map(({aircraft}) => aircraft), total: matches.length};
}
