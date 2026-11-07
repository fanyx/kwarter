"use strict";

const connectedWindowIds = new Set();
const connectedDockIds = new Set();
const warnedSignals = new Set();
const warnedTileIds = new Set();
const retriedOutput = new Set();

module.exports = {
    connectedWindowIds,
    connectedDockIds,
    warnedSignals,
    warnedTileIds,
    retriedOutput,
};
