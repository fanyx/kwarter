"use strict";

const { MAX_WINDOWS, chooseVictimIndex } = require("./layout");
const {
    isAlive,
    windowId,
    resolveOutput,
    desktopFor,
    windowOnActivity,
    resolveRoot,
    eligible,
    stateKey,
} = require("./windows");
const { connectedWindowIds } = require("./registry");
const { scheduleApply } = require("./schedule");

const states = {};
const autoMinimized = new WeakSet();

function markAutoMinimized(w) {
    autoMinimized.add(w);
}

function markManualMinimized(w) {
    autoMinimized.delete(w);
}

function isAutoMinimized(w) {
    return autoMinimized.has(w);
}

function stateFor(output, desktop) {
    const key = stateKey(output, desktop);
    let state = states[key];
    if (!state) {
        state = {
            key: key,
            output: output,
            desktop: desktop,
            slots: [],
            lru: [],
            minimized: [],
            applying: false,
            applyScheduled: false,
        };
        states[key] = state;
    }
    return state;
}

function findStateContaining(w) {
    if (!w) {
        return null;
    }
    return (
        Object.values(states).find(
            (state) => state.slots.includes(w) || state.minimized.includes(w)
        ) || null
    );
}

function detachFromState(state, w) {
    state.slots = state.slots.filter((item) => item !== w);
    state.lru = state.lru.filter((item) => item !== w);
    state.minimized = state.minimized.filter((item) => item !== w);
}

function touch(state, w) {
    const index = state.lru.indexOf(w);
    if (index !== -1) {
        state.lru.splice(index, 1);
    }
    state.lru.push(w);
}

function sameTilingContext(a, b) {
    return (
        resolveOutput(a) === resolveOutput(b) &&
        desktopFor(a) === desktopFor(b) &&
        windowOnActivity(a) &&
        windowOnActivity(b)
    );
}

function chooseVictim(state) {
    const candidates = state.lru.filter(isAlive);
    if (candidates.length === 0) {
        return null;
    }

    const windows = workspace.windowList();
    const ids = candidates.map(windowId);
    const blocked = [];

    for (const candidate of candidates) {
        const candidateId = windowId(candidate);

        if (candidate.fullScreen) {
            blocked.push(candidateId);
            continue;
        }

        let hasVisibleChild = false;
        for (const other of windows) {
            if (!other || other.deleted || other.minimized) {
                continue;
            }
            if (windowId(other) === candidateId) {
                continue;
            }
            if (resolveRoot(other) !== candidate) {
                continue;
            }
            if (!sameTilingContext(other, candidate)) {
                continue;
            }
            hasVisibleChild = true;
            break;
        }
        if (hasVisibleChild) {
            blocked.push(candidateId);
        }
    }

    const index = chooseVictimIndex(ids, blocked);
    return index >= 0 ? candidates[index] : null;
}

function addToState(state, w) {
    if (state.slots.length < MAX_WINDOWS) {
        state.slots.push(w);
        touch(state, w);
        return;
    }

    const victim = chooseVictim(state) || state.slots[0];
    const index = state.slots.indexOf(victim);
    if (index === -1) {
        scheduleApply(state);
        return;
    }

    detachFromState(state, victim);
    markAutoMinimized(victim);
    victim.minimized = true;
    state.minimized.push(victim);

    state.slots.splice(index, 0, w);
    touch(state, w);
}

function pruneState(state) {
    const slots = [];
    const minimized = state.minimized.filter((w) => isAlive(w) && eligible(w));

    for (const w of state.slots) {
        if (!isAlive(w) || !eligible(w)) {
            continue;
        }
        if (w.minimized) {
            if (minimized.indexOf(w) === -1) {
                minimized.push(w);
            }
            continue;
        }
        slots.push(w);
    }

    for (const w of state.slots.concat(state.minimized)) {
        if (
            slots.indexOf(w) === -1 &&
            minimized.indexOf(w) === -1 &&
            !isAlive(w)
        ) {
            connectedWindowIds.delete(windowId(w));
        }
    }

    state.slots = slots;
    state.lru = state.lru.filter((w) => state.slots.indexOf(w) !== -1);
    state.minimized = minimized;

    if (state.slots.length === 0 && state.minimized.length === 0) {
        delete states[state.key];
    }
}

module.exports = {
    states,
    stateFor,
    findStateContaining,
    detachFromState,
    touch,
    sameTilingContext,
    chooseVictim,
    addToState,
    pruneState,
    markAutoMinimized,
    markManualMinimized,
    isAutoMinimized,
};
