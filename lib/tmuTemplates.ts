import {formatZuluDate} from "@/lib/date";
import {parseReleaseTime} from "@/lib/releaseTime";

type Values = Record<string, string>;

export type TemplateField = {
    name: string,
    label: string,
    initial?: string,
    /** Suggestions. Any other text is fine too. */
    options?: string[],
    /** Takes 2330 or +30. The text gets the zulu time. */
    isTime?: boolean,
    isOptional?: boolean,
    placeholder?: string,
}

export type TmuTemplate = {
    label: string,
    fields: TemplateField[],
    /**
     * What the message is about. The message starts with it, so a newer message about the same thing can replace its
     * notice, for example to extend a ground stop.
     */
    getSubject?: (values: Values) => string,
    getText: (values: Values) => string,
    /** Restrictions are also posted as a notice. The end of one removes the notice. */
    notice?: 'post' | 'remove',
}

const AIRPORT: TemplateField = {name: 'airport', label: 'Airport'};
const FIX: TemplateField = {name: 'fix', label: 'Fix'};
// Empty for every airport
const FROM: TemplateField = {name: 'from', label: 'From', isOptional: true, placeholder: 'ALL'};
const TO: TemplateField = {...AIRPORT, label: 'To'};
const UNTIL: TemplateField = {name: 'until', label: 'Until', isTime: true, isOptional: true};
const REASON: TemplateField = {
    name: 'reason',
    label: 'Reason',
    initial: 'VOLUME',
    options: ['VOLUME', 'WEATHER', 'RUNWAY', 'STAFFING', 'EQUIPMENT', 'EMERGENCY'],
};

const until = (values: Values) => values.until ? `UNTIL ${values.until}` : 'UNTIL FURTHER NOTICE';

const groundStop = ({airport}: Values) => `GROUND STOP: NO DEPARTURES TO ${airport}`;
const departureStop = ({airport}: Values) => `DEPARTURE STOP: NO DEPARTURES FROM ${airport}`;
const delayProgram = ({airport}: Values) => `GROUND DELAY PROGRAM TO ${airport}`;
const callForRelease = ({from, airport}: Values) => `CALL FOR RELEASE: ${from || 'ALL'} DEPARTURES TO ${airport}`;
const milesInTrail = ({airport, fix}: Values) => `${airport} via ${fix}`;
const fixClosed = ({fix}: Values) => `${fix} CLOSED`;
const reroute = ({airport}: Values) => `REROUTE: DEPARTURES TO ${airport}`;

/** What a TMU sends often. Add or change messages here. */
export const TMU_TEMPLATES: TmuTemplate[] = [
    {
        label: 'Ground stop',
        fields: [AIRPORT, UNTIL, REASON],
        getSubject: groundStop,
        getText: (values) => `${groundStop(values)} ${until(values)} DUE TO ${values.reason}`,
        notice: 'post',
    },
    {
        label: 'GS lifted',
        fields: [AIRPORT, {name: 'next', label: 'Next', initial: 'RESUME NORMAL DEPARTURES', options: ['RESUME NORMAL DEPARTURES', 'CALL FOR RELEASE']}],
        getSubject: groundStop,
        getText: ({airport, next}) => `GROUND STOP TO ${airport} LIFTED, ${next}`,
        notice: 'remove',
    },
    {
        label: 'Departure stop',
        fields: [AIRPORT, UNTIL, REASON],
        getSubject: departureStop,
        getText: (values) => `${departureStop(values)} ${until(values)} DUE TO ${values.reason}`,
        notice: 'post',
    },
    {
        label: 'DS lifted',
        fields: [AIRPORT],
        getSubject: departureStop,
        getText: ({airport}) => `DEPARTURE STOP FROM ${airport} LIFTED, RESUME NORMAL DEPARTURES`,
        notice: 'remove',
    },
    {
        label: 'Delay program',
        fields: [AIRPORT, UNTIL, {name: 'delay', label: 'Average delay', initial: '30'}, REASON],
        getSubject: delayProgram,
        getText: (values) => `${delayProgram(values)} ${until(values)}, AVERAGE DELAY ${values.delay} MIN DUE TO ${values.reason}`,
        notice: 'post',
    },
    {
        label: 'GDP ended',
        fields: [AIRPORT],
        getSubject: delayProgram,
        getText: ({airport}) => `DELAY PROGRAM TO ${airport} ENDED`,
        notice: 'remove',
    },
    {
        label: 'Call for release',
        fields: [FROM, TO, UNTIL],
        getSubject: callForRelease,
        getText: (values) => `${callForRelease(values)} ${until(values)}, SUBMIT A RELEASE REQUEST`,
        notice: 'post',
    },
    {
        label: 'CFR ended',
        fields: [FROM, TO],
        getSubject: callForRelease,
        getText: ({from, airport}) => `RELEASES ${from ? `FROM ${from} ` : ''}TO ${airport} NO LONGER REQUIRED`,
        notice: 'remove',
    },
    {
        label: 'Miles in trail',
        fields: [AIRPORT, FIX, {name: 'miles', label: 'Miles', initial: '20'}, UNTIL],
        getSubject: milesInTrail,
        getText: (values) => `${milesInTrail(values)} ${values.miles} MIT ${until(values)}`,
        notice: 'post',
    },
    {
        label: 'MIT ended',
        fields: [AIRPORT, FIX],
        getSubject: milesInTrail,
        getText: ({airport, fix}) => `MILES IN TRAIL TO ${airport} OVER ${fix} ENDED`,
        notice: 'remove',
    },
    {
        label: 'Fix closed',
        fields: [FIX, UNTIL, {...REASON, initial: 'WEATHER'}],
        getSubject: fixClosed,
        getText: (values) => `${fixClosed(values)} ${until(values)} DUE TO ${values.reason}`,
        notice: 'post',
    },
    {
        label: 'Fix open',
        fields: [FIX],
        getSubject: fixClosed,
        getText: ({fix}) => `${fix} OPEN`,
        notice: 'remove',
    },
    {
        label: 'Reroute',
        fields: [AIRPORT, {name: 'route', label: 'Route'}, UNTIL],
        getSubject: reroute,
        getText: (values) => `${reroute(values)} VIA ${values.route} ${until(values)}`,
        notice: 'post',
    },
    {
        label: 'Holding',
        fields: [AIRPORT, FIX, {name: 'efc', label: 'EFC', isTime: true}, REASON],
        getText: ({airport, fix, efc, reason}) => `EXPECT HOLDING FOR ${airport} AT ${fix}, EFC ${efc} DUE TO ${reason}`,
    },
    {
        label: 'Flow change',
        fields: [AIRPORT, {name: 'flow', label: 'Flow', initial: 'SOUTH', options: ['NORTH', 'SOUTH', 'EAST', 'WEST']}, {name: 'at', label: 'At', isTime: true}],
        getText: ({airport, flow, at}) => `${airport} CHANGING TO ${flow} FLOW AT ${at}`,
    },
    {
        label: 'Contact TMU',
        fields: [],
        getText: () => 'CONTACT TMU',
    },
];

export type FilledTemplate = {
    text: string,
    subject?: string,
    /** The end time, if the template has one. */
    expiresAt: Date | null,
    /** The label of the first field that is empty or not a time. */
    problem?: string,
}

/** The message with the values in it. Empty and wrong values show as ___. */
export const fillTemplate = ({fields, getText, getSubject}: TmuTemplate, typed: Values, now = Date.now()): FilledTemplate => {
    const values: Values = {};
    let expiresAt: Date | null = null;
    let problem: string | undefined;

    for (const {name, label, initial = '', isTime, isOptional} of fields) {
        const input = (typed[name] ?? initial).trim().toUpperCase();
        const release = isTime ? parseReleaseTime(input, now) : null;
        // Only plain times make sense here, not B2300 or ANY.
        const time = release?.mode === 'window' ? release.time : null;
        const isProblem = input ? isTime && !time : !isOptional;

        if (isProblem) problem ??= label;
        if (name === 'until') expiresAt = time;
        values[name] = isProblem ? '___' : time ? formatZuluDate(time, true) : input;
    }

    return {text: getText(values), subject: getSubject?.(values), expiresAt, problem};
}

/** The notices that a message about `subject` replaces or ends. */
export const findNoticesAbout = <T extends { message: string }>(subject: string | undefined, notices: T[]): T[] =>
    subject ? notices.filter(({message}) => message.startsWith(`${subject} `)) : [];
