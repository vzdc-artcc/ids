import assert from "node:assert/strict";
import {test} from "node:test";
import {acknowledge, canAcknowledge, getAcknowledgeText, isAcknowledged, updateAcknowledgments} from "@/lib/acknowledgments";
import type {Acknowledgments} from "@/lib/acknowledgments";
import {getConflictPairs} from "@/lib/conflicts";
import type {ConflictPair} from "@/lib/conflicts";
import type {ConflictAlert} from "@/types/conflict-probing";

const START = 1_000_000_000_000;
const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** The conflict of A and B. The changes are for both, and those of `a` only for A. */
const getPair = (changes: Partial<ConflictAlert> = {}, a: Partial<ConflictAlert> = {}): ConflictPair => {
    const alert = (callsign: string, other: string): ConflictAlert => ({
        callsign,
        conflicting_callsign: other,
        conflict_level: 'YELLOW',
        conflict_time_minutes_ahead: 10,
        confidence: 'FIRM',
        confidence_reasons: [],
        latitude: 38,
        longitude: -77,
        altitude: 33000,
        heading: 90,
        vertical_speed: 0,
        clearance: '33000 ROUTE',
        profile: [[0, 33000], [10, 33000]],
        track: [[-77, 38], [-76, 38]],
        ...changes,
    } as ConflictAlert);
    return getConflictPairs([{...alert('A', 'B'), ...a}, alert('B', 'A')])[0];
}

const hide = (pair: ConflictPair): Acknowledgments => ({[pair.key]: acknowledge(pair, START)});

/** Why it is shown again after 15 seconds, or undefined while it is hidden. */
const getChange = (before: ConflictPair, after: ConflictPair) =>
    updateAcknowledgments(hide(before), [after], START + 15 * SECOND)[before.key].change;

test('a conflict that is happening, or firm, red and near, cannot be hidden', () => {
    const can = (changes: Partial<ConflictAlert>) => canAcknowledge(getPair(changes));

    assert.equal(can({conflict_level: 'RED', conflict_time_minutes_ahead: 0}), false);
    assert.equal(can({conflict_level: 'RED', conflict_time_minutes_ahead: 0, confidence: 'MAYBE'}), false);
    assert.equal(can({conflict_level: 'RED', conflict_time_minutes_ahead: 2.9}), false);
    assert.equal(can({conflict_level: 'RED', conflict_time_minutes_ahead: 3}), true);
    assert.equal(can({conflict_level: 'RED', conflict_time_minutes_ahead: 2.9, confidence: 'MAYBE'}), true);
    assert.equal(can({conflict_time_minutes_ahead: 0}), true);
});

test('one that cannot be hidden is shown, whatever is stored', () => {
    const lost = getPair({conflict_level: 'RED', conflict_time_minutes_ahead: 0});
    // Stored by a map with newer data, or before the clock of the service went back.
    const stored = updateAcknowledgments({[lost.key]: acknowledge(getPair(), START + 10 * MINUTE)}, [lost], START);
    assert.equal(isAcknowledged(stored, lost), false);
    assert.equal(isAcknowledged(stored, getPair()), true);
    assert.ok(!getAcknowledgeText(lost).includes('Click to hide'));
    assert.ok(getAcknowledgeText(getPair()).includes('Click to hide'));
});

test('it stays hidden while nothing important changes', () => {
    assert.equal(getChange(getPair(), getPair()), undefined);
    assert.equal(getChange(getPair(), getPair({conflict_time_minutes_ahead: 9})), undefined);
    assert.equal(getChange(getPair(), getPair({}, {vertical_speed: 200})), undefined);
    assert.equal(getChange(getPair({conflict_level: 'RED'}), getPair()), undefined);
});

test('it is shown again when it gets worse or changes', () => {
    const red = {conflict_level: 'RED'} as const;
    assert.equal(getChange(getPair({confidence: 'MAYBE'}), getPair()), 'no longer a maybe');
    assert.equal(getChange(getPair(), getPair(red)), 'now red');
    assert.equal(getChange(getPair(), getPair({conflict_time_minutes_ahead: 2.9})), 'under 3 min');
    assert.equal(getChange(getPair(), getPair({conflict_time_minutes_ahead: 7})), 'earlier than before');
    assert.equal(getChange(getPair(), getPair({}, {vertical_speed: 1500})), 'A is climbing');
    assert.equal(getChange(getPair(), getPair({}, {clearance: '35000 ROUTE'})), 'A has a new altitude or route');
    assert.equal(getChange(getPair(red), getPair({...red, conflict_time_minutes_ahead: 2.9})), 'under 3 min');
    assert.equal(getChange(getPair(red), getPair({...red, conflict_time_minutes_ahead: 0})), 'separation lost');
});

test('a hidden near conflict is shown again once it is red', () => {
    const near = {conflict_time_minutes_ahead: 2} as const;
    assert.equal(getChange(getPair(near), getPair({...near, conflict_level: 'RED'})), 'now red');
    assert.equal(getChange(getPair({...near, conflict_level: 'RED', confidence: 'MAYBE'}), getPair({...near, conflict_level: 'RED'})),
        'no longer a maybe');
});

test('it is a new conflict after it was missing for a minute, or not seen for a few', () => {
    const pair = getPair();
    const isHiddenAfter = (gap: number) => {
        const missing = updateAcknowledgments(hide(pair), [], START + 15 * SECOND);
        return pair.key in updateAcknowledgments(missing, [pair], START + 15 * SECOND + gap);
    };
    assert.equal(isHiddenAfter(45 * SECOND), true);
    assert.equal(isHiddenAfter(75 * SECOND), false);

    assert.equal(pair.key in updateAcknowledgments(hide(pair), [pair], START + 2 * MINUTE), true);
    assert.equal(pair.key in updateAcknowledgments(hide(pair), [pair], START + 4 * MINUTE), false);
});

test('two maps with different updates agree instead of undoing each other forever', () => {
    const before = getPair();
    for (const [older, newer] of [
        [[before], []],
        [[], [before]],
        [[before], [getPair({}, {vertical_speed: 1500})]],
        [[before], [getPair({}, {clearance: '35000 ROUTE'})]],
    ]) {
        let stored = hide(before);
        let changes = 0;
        for (let i = 0; i < 20; i++) {
            const isNewer = i % 2 === 0;
            const next = updateAcknowledgments(stored, isNewer ? newer : older, START + (isNewer ? 30 : 15) * SECOND);
            if (next !== stored) changes++;
            stored = next;
        }
        assert.ok(changes <= 2, `${changes} changes`);
    }
});
