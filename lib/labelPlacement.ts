/** All in pixels on the map, with the center of the box or aircraft. */
export type Point = [x: number, y: number];
export type Box = { x: number, y: number, width: number, height: number };

type Aircraft = {
    position: Point,
    heading: number,
    width: number,
    height: number,
}

type Obstacles = {
    /** What a label should not cover, like aircraft and the texts of the map. */
    boxes: Box[],
    /** Lines that are better not covered. */
    tracks: Point[][],
    width: number,
    height: number,
}

const DIRECTIONS = 24;
const DISTANCES = [9, 16, 26, 38, 52];
// The first round does not know where later labels go.
const ROUNDS = 3;

const getSharedLength = (a: number, aSize: number, b: number, bSize: number) =>
    Math.max(0, Math.min(a + aSize / 2, b + bSize / 2) - Math.max(a - aSize / 2, b - bSize / 2));

const getOverlap = (a: Box, b: Box) =>
    getSharedLength(a.x, a.width, b.x, b.width) * getSharedLength(a.y, a.height, b.y, b.height);

/** The length of the part of a line that is in a box. */
const getLengthInside = ([x1, y1]: Point, [x2, y2]: Point, {x, y, width, height}: Box) => {
    let [start, end] = [0, 1];

    for (const [from, delta, middle, size] of [[x1, x2 - x1, x, width], [y1, y2 - y1, y, height]]) {
        const [low, high] = [middle - size / 2 - from, middle + size / 2 - from];
        if (delta === 0) {
            if (low > 0 || high < 0) return 0;
            continue;
        }
        start = Math.max(start, Math.min(low / delta, high / delta));
        end = Math.min(end, Math.max(low / delta, high / delta));
    }

    return Math.max(0, end - start) * Math.hypot(x2 - x1, y2 - y1);
}

/** Where a line from a point to a box ends. */
export const getNearestPoint = ([px, py]: Point, {x, y, width, height}: Box): Point => [
    Math.min(Math.max(px, x - width / 2), x + width / 2),
    Math.min(Math.max(py, y - height / 2), y + height / 2),
];

const clamp = (value: number) => Math.min(1, Math.max(-1, value));

const getCandidates = ({position: [x, y], heading, width, height}: Aircraft) =>
    DISTANCES.flatMap((distance) => Array.from({length: DIRECTIONS}, (_, i) => {
        const angle = i / DIRECTIONS * 2 * Math.PI;
        const [dx, dy] = [Math.sin(angle), -Math.cos(angle)];

        return {
            box: {
                x: x + dx * distance + clamp(dx * 1.5) * width / 2,
                y: y + dy * distance + clamp(dy * 1.5) * height / 2,
                width,
                height,
            },
            // Close to the aircraft, and rather behind it than in front.
            cost: distance + 6 * Math.cos(angle - heading * Math.PI / 180),
        };
    }));

const MAX_DISTANCE = DISTANCES[DISTANCES.length - 1];

/** What a label can cover wherever it goes. */
const getReach = ({position: [x, y], width, height}: Aircraft): Box =>
    ({x, y, width: 2 * (MAX_DISTANCE + width), height: 2 * (MAX_DISTANCE + height)});

const isTouching = (a: Box, b: Box) =>
    Math.abs(a.x - b.x) * 2 <= a.width + b.width && Math.abs(a.y - b.y) * 2 <= a.height + b.height;

/**
 * Finds a place for the label of every aircraft. The first aircraft get the best places.
 * It tries many places for each, so use `placeSimply` for aircraft that matter less.
 */
export const placeLabels = (aircraft: Aircraft[], {boxes, tracks, width, height}: Obstacles): Box[] => {
    const placed: Box[] = [];
    // Only what is near can matter, and the rest takes too long with much traffic.
    const reaches = aircraft.map(getReach);
    const segments = tracks.flatMap((track) => track.slice(1).map((end, i) => {
        const start = track[i];
        const box = {
            x: (start[0] + end[0]) / 2,
            y: (start[1] + end[1]) / 2,
            width: Math.abs(end[0] - start[0]),
            height: Math.abs(end[1] - start[1]),
        };
        return {start, end, box};
    }));
    const near = reaches.map((reach) => ({
        boxes: boxes.filter((box) => isTouching(reach, box)),
        segments: segments.filter(({box}) => isTouching(reach, box)),
        labels: reaches.flatMap((other, i) => other !== reach && isTouching(reach, other) ? [i] : []),
    }));

    /** Stops at `limit`, as the cost only gets higher. */
    const getCost = (index: number, box: Box, start: number, limit: number) => {
        const {position} = aircraft[index];
        let cost = start;

        const inside = getOverlap(box, {x: width / 2, y: height / 2, width, height});
        cost += 20 * (box.width * box.height - inside);
        for (const other of near[index].boxes) cost += 2 * getOverlap(box, other);
        if (cost >= limit) return cost;
        for (const {start, end} of near[index].segments) cost += getLengthInside(start, end, box);
        for (const i of near[index].labels) {
            const other = placed[i];
            if (!other) continue;
            if (cost >= limit) return cost;
            cost += 20 * getOverlap(box, other);
            // Nor may the line between an aircraft and its label go through another label.
            cost += 20 * getLengthInside(position, getNearestPoint(position, box), other);
            cost += 20 * getLengthInside(aircraft[i].position, getNearestPoint(aircraft[i].position, other), box);
        }

        return cost;
    };

    const candidates = aircraft.map(getCandidates);
    for (let round = 0; round < ROUNDS; round++) {
        candidates.forEach((options, index) => {
            let best = Infinity;
            let bestBox = options[0].box;
            for (const {box, cost} of options) {
                const total = getCost(index, box, cost, best);
                if (total < best) [best, bestBox] = [total, box];
            }
            placed[index] = bestBox;
        });
    }

    return placed;
}

/** Puts each label right next to its aircraft, on the side with the most space. Fast enough for all traffic. */
export const placeSimply = (aircraft: Aircraft[], boxes: Box[]): Box[] => {
    const placed: Box[] = [];

    for (const {position: [x, y], width, height} of aircraft) {
        const [dx, dy] = [DISTANCES[0] + width / 2, DISTANCES[0] + height / 2];
        const options = [[x + dx, y], [x - dx, y], [x, y + dy], [x, y - dy]].map(([boxX, boxY]) => {
            const box = {x: boxX, y: boxY, width, height};
            return {box, cost: [...boxes, ...placed].reduce((sum, other) => sum + getOverlap(box, other), 0)};
        });
        placed.push(options.reduce((best, option) => option.cost < best.cost ? option : best).box);
    }

    return placed;
}
