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

// Publisheet cut "1,5" down to 1; the app reads it as 1.5. Replay what Publisheet read.
const asRead = (typed) => (typed.includes(",") ? String(parseFloat(typed)) : typed);

golden.forEach((run, n) => {
  test(`${run.sheet} recording ${n + 1}`, () => {
    const { cells } = require(`../sheets/${run.sheet}.json`);
    const firstRow = run.sheet === "slitting-plan" ? 2 : 1;
    const addr = (r, c) => String.fromCharCode(65 + c) + (r + firstRow);
    const sheet = new Sheet(cells);
    run.steps.forEach((step, i) => {
      const at = addr(step.r, step.c);
      const where = `step ${i + 1}: ${at} = ${JSON.stringify(step.v)}`;
      assert.strictEqual(sheet.input(at), asRead(step.shown), `${where} edit box`);
      sheet.set(at, asRead(step.v));
      step.grid.forEach((row, r) => row.forEach((text, c) => {
        const cell = sheet.cells[addr(r, c)];
        if (cell) assert.strictEqual(asPublisheet(cell.text), text, `${where} -> ${addr(r, c)}`);
      }));
    });
  });
});

test("decimal commas", () => {
  const { cells } = require("../sheets/slitting-plan.json");
  const read = { "140,5": 140.5, "140.5": 140.5, "0,45": 0.45, ",5": 0.5, "-1,5": -1.5,
    "1.234,5": 1234.5, "1,234.5": 1234.5, "1,234,567": 1234567, "1250": 1250 };
  for (const [typed, value] of Object.entries(read)) {
    const sheet = new Sheet(cells);
    sheet.set("A3", typed);
    assert.strictEqual(sheet.get("A3"), value, typed);
    assert.strictEqual(sheet.get("C3"), value * 5, typed);
  }
});
