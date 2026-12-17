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

/** Finds a place for the label of every aircraft. The first aircraft get the best places. */
export const placeLabels = (aircraft: Aircraft[], {boxes, tracks, width, height}: Obstacles): Box[] => {
    const placed: Box[] = [];

    const getCost = (index: number, box: Box) => {
        const {position} = aircraft[index];
        let cost = 0;

        const inside = getOverlap(box, {x: width / 2, y: height / 2, width, height});
        cost += 20 * (box.width * box.height - inside);
        for (const other of boxes) cost += 2 * getOverlap(box, other);
        for (const track of tracks) {
            for (let i = 1; i < track.length; i++) cost += getLengthInside(track[i - 1], track[i], box);
        }
        placed.forEach((other, i) => {
            if (i === index) return;
            cost += 20 * getOverlap(box, other);
            // Nor may the line between an aircraft and its label go through another label.
            cost += 20 * getLengthInside(position, getNearestPoint(position, box), other);
            cost += 20 * getLengthInside(aircraft[i].position, getNearestPoint(aircraft[i].position, other), box);
        });

        return cost;
    };

    const candidates = aircraft.map(getCandidates);
    for (let round = 0; round < ROUNDS; round++) {
        candidates.forEach((options, index) => {
            let best = Infinity;
            let bestBox = options[0].box;
            for (const {box, cost} of options) {
                const total = cost + getCost(index, box);
                if (total < best) [best, bestBox] = [total, box];
            }
            placed[index] = bestBox;
        });
    }

    return placed;
}
