"use strict";

const { swapDirection } = require("./actions/swap");

function registerShortcutLogged(title, text, sequence, callback) {
    const shortcutTitle = `Kwarter: ${title}`;
    const shortcutText = `Kwarter: ${text}`;
    if (!registerShortcut(shortcutTitle, shortcutText, sequence, callback)) {
        print(`kwarter: failed to register shortcut "${shortcutTitle}" (${sequence})`);
    }
}

const SWAPS = [
    ["Swap Left", "Swap window left", "Meta+Left", -1, 0],
    ["Swap Right", "Swap window right", "Meta+Right", 1, 0],
    ["Swap Up", "Swap window up", "Meta+Up", 0, -1],
    ["Swap Down", "Swap window down", "Meta+Down", 0, 1],
];

function registerAllShortcuts() {
    for (const [title, text, sequence, dx, dy] of SWAPS) {
        registerShortcutLogged(title, text, sequence, () => swapDirection(dx, dy));
    }
}

module.exports = {
    registerAllShortcuts,
};
