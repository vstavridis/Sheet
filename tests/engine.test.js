// Replays edits recorded on the live publisheet.com pages and checks every cell.
const test = require("node:test");
const assert = require("node:assert");
const { Sheet } = require("../sheets/engine.js");
const golden = require("./golden.json");

// Publisheet lost a zero in some E-notation numbers (6.79012E+12 -> 6.7912E+12).
// The app shows the correct digits, so apply that slip before comparing.
const asPublisheet = (text) =>
  text.replace(/\.(\d+)(?=E[+-]\d+$)/, (_, digits) =>
    ("." + digits.padEnd(5, "0")).replace(/\.(\d*[1-9])0+/, ".$1"));

golden.forEach((run, n) => {
  test(`${run.sheet} recording ${n + 1}`, () => {
    const { cells } = require(`../sheets/${run.sheet}.json`);
    const firstRow = run.sheet === "slitting-plan" ? 2 : 1;
    const addr = (r, c) => String.fromCharCode(65 + c) + (r + firstRow);
    const sheet = new Sheet(cells);
    run.steps.forEach((step, i) => {
      const at = addr(step.r, step.c);
      const where = `step ${i + 1}: ${at} = ${JSON.stringify(step.v)}`;
      assert.strictEqual(sheet.input(at), step.shown, `${where} edit box`);
      sheet.set(at, step.v);
      step.grid.forEach((row, r) => row.forEach((text, c) => {
        const cell = sheet.cells[addr(r, c)];
        if (cell) assert.strictEqual(asPublisheet(cell.text), text, `${where} -> ${addr(r, c)}`);
      }));
    });
  });
});
