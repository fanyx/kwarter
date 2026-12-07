"use strict";

const { GAP, slotRects, rectsClose } = require("./layout");
const {
    isAlive,
    windowId,
    detachNativeTile,
    contains,
} = require("./windows");
const { states, findStateContaining, pruneState } = require("./state");
const { scheduleApply } = require("./schedule");
const { defer } = require("./timing");

function setMaximizeIfNeeded(w, vertical, horizontal) {
    if (w.fullScreen) {
        return;
    }

    const desired = (vertical ? 1 : 0) | (horizontal ? 2 : 0);
    const current = typeof w.maximizeMode === "number" ? w.maximizeMode : null;
    if (current !== null && (current & 3) === desired) {
        return;
    }

    w.setMaximize(vertical, horizontal);
}

function verifyState(state, targets) {
    if (!state || !targets || targets.length === 0) {
        return;
    }

    defer(() => {
        for (const target of targets) {
            const w = target.w;
            if (!isAlive(w) || w.fullScreen || w.minimized) {
                continue;
            }
            if (w.move === true || w.resize === true) {
                continue;
            }
            if (findStateContaining(w) !== state || state.slots.indexOf(w) === -1) {
                continue;
            }
            if (!rectsClose(w.frameGeometry, target.rect, 1)) {
                w.frameGeometry = {
                    x: target.rect.x,
                    y: target.rect.y,
                    width: target.rect.width,
                    height: target.rect.height,
                };
            }
        }
    });
}

function expectedSlotRect(state, w) {
    const index = state.slots.indexOf(w);
    if (index === -1 || state.slots.length < 2) {
        return null;
    }
    const area = workspace.clientArea(KWin.MaximizeArea, state.output, state.desktop);
    if (!area || area.width <= 0 || area.height <= 0) {
        return null;
    }
    const slot = slotRects(state.slots.length, area, GAP)[index];
    if (!slot) {
        return null;
    }
    const minSize = w.minSize || { width: 0, height: 0 };
    return {
        x: slot.x,
        y: slot.y,
        width: Math.max(slot.width, minSize.width),
        height: Math.max(slot.height, minSize.height),
    };
}

function reconcileGeometry(w) {
    if (!isAlive(w) || w.move === true || w.resize === true) {
        return;
    }
    if (w.fullScreen || w.minimized) {
        return;
    }
    const state = findStateContaining(w);
    if (!state || state.applying || state.slots.indexOf(w) === -1) {
        return;
    }
    const rect = expectedSlotRect(state, w);
    if (rect && !rectsClose(w.frameGeometry, rect, 1)) {
        scheduleApply(state);
    }
}

function applyState(state) {
    if (state.applying) {
        return;
    }
    if (!contains(workspace.screens, state.output)) {
        return;
    }
    if (!contains(workspace.desktops, state.desktop)) {
        return;
    }
    if (state.slots.some((w) => w && (w.move === true || w.resize === true))) {
        return;
    }

    state.applying = true;
    try {
        pruneState(state);

        const slots = state.slots.slice();
        const n = slots.length;
        if (n === 0) {
            if (state.minimized.length === 0) {
                delete states[state.key];
            }
            return;
        }

        const area = workspace.clientArea(KWin.MaximizeArea, state.output, state.desktop);
        if (!area || area.width <= 0 || area.height <= 0) {
            print("kwarter: empty work area, skipping apply");
            return;
        }

        if (n === 1) {
            const only = slots[0];
            if (only && !only.minimized && detachNativeTile(only)) {
                setMaximizeIfNeeded(only, true, true);
            }
            return;
        }

        for (const w of slots) {
            if (!w || w.fullScreen || w.minimized) {
                continue;
            }
            if (!detachNativeTile(w)) {
                continue;
            }
            setMaximizeIfNeeded(w, false, false);
        }

        const rects = slotRects(n, area, GAP);
        const targets = [];

        for (let i = 0; i < n; i++) {
            const w = slots[i];
            if (!w || w.fullScreen || w.minimized) {
                continue;
            }
            if (!detachNativeTile(w)) {
                continue;
            }
            const minSize = w.minSize || { width: 0, height: 0 };
            const slot = rects[i];
            const rect = {
                x: slot.x,
                y: slot.y,
                width: Math.max(slot.width, minSize.width),
                height: Math.max(slot.height, minSize.height),
            };
            w.frameGeometry = {
                x: rect.x,
                y: rect.y,
                width: rect.width,
                height: rect.height,
            };
            targets.push({ w: w, rect: rect });
        }

        verifyState(state, targets);
    } finally {
        state.applying = false;
    }
}

module.exports = {
    applyState,
    reconcileGeometry,
};
