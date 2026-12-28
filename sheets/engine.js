// Spreadsheet engine: reproduces how Publisheet calculated, formatted and edited
// the two published sheets. Used by app.py (in the browser) and by the tests.
(function (root) {
  const DIV0 = "#DIV/0!", VALUE = "#VALUE!";

  class CellError extends Error {}
  const fail = (code) => { throw new CellError(code); };

  // --- formulas -----------------------------------------------------------
  // Supports what the sheets use: + - * /, brackets, numbers, references,
  // and SUM / AVERAGE / PRODUCT over a reference or range.
  const tokenize = (src) =>
    src.match(/\d+(?:\.\d+)?|[A-Z]+\d+(?::[A-Z]+\d+)?|[A-Z]+(?=\()|[-+*/()]/g);

  function expand(ref) {
    const [a, b = a] = ref.split(":");
    const [, col, from] = a.match(/([A-Z])(\d+)/), to = +b.match(/\d+/)[0];
    const out = [];
    for (let r = +from; r <= to; r++) out.push(col + r);
    return out;
  }

  const refsOf = (formula) =>
    tokenize(formula.slice(1)).filter((t) => /^[A-Z]+\d/.test(t)).flatMap(expand);

  function toNumber(v) {
    const n = typeof v === "number" ? v : parseFloat(v);
    return Number.isNaN(n) ? fail(VALUE) : n;
  }

  const FUNCTIONS = {
    SUM: (vals) => vals.filter((v) => typeof v === "number").reduce((a, b) => a + b, 0),
    AVERAGE: (vals) => {
      const nums = vals.filter((v) => typeof v === "number");
      return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : fail(VALUE);
    },
    PRODUCT: (vals) => vals.map(toNumber).reduce((a, b) => a * b, 1),
  };

  function evaluate(formula, get) {
    const t = tokenize(formula.slice(1));
    let i = 0;
    function atom() {
      const tok = t[i++];
      if (tok === "(") { const v = sum(); i++; return v; }
      if (tok === "-") return -toNumber(atom());
      if (FUNCTIONS[tok]) {
        const vals = expand(t[i + 1]).map(get);
        i += 3;
        return FUNCTIONS[tok](vals);
      }
      if (/^\d/.test(tok)) return parseFloat(tok);
      const v = get(tok);
      return t.length === 1 && (v === DIV0 || v === VALUE) ? "" : v; // "=C3" hides C3's error
    }
    function term() {
      let v = atom();
      while (t[i] === "*" || t[i] === "/") {
        const op = t[i++], a = toNumber(v), b = toNumber(atom());
        v = op === "*" ? a * b : a / b;
        if (Number.isNaN(v)) fail(VALUE);           // 0/0
        if (op === "/" && !Number.isFinite(v)) fail(DIV0);
      }
      return v;
    }
    function sum() {
      let v = term();
      while (t[i] === "+" || t[i] === "-") {
        const op = t[i++], a = toNumber(v), b = toNumber(term());
        v = op === "+" ? a + b : a - b;
      }
      return v;
    }
    return sum();
  }

  // --- number formatting (Excel "General": at most 11 characters) ----------
  const strip = (s) => (s.includes(".") ? s.replace(/(?:\.0*|(\.\d*[1-9])0+)$/, "$1") : s);
  const stripExp = (s) =>
    s.replace(/(?:\.0*|(\.\d*[1-9])0+)E/, "$1E").replace(/(E[+-])(\d)$/, "$10$2");

  function general(v) {
    if (Number.isInteger(v) && Math.abs(v) < 2 ** 31) return String(v);
    const width = v < 0 ? 12 : 11, mag = Math.floor(Math.log10(Math.abs(v)));
    let o;
    if (mag >= -4 && mag <= -1) o = v.toPrecision(10 + mag);
    else if (Math.abs(mag) <= 9) {
      o = strip(v.toFixed(12));
      if (o.length > width) o = v.toPrecision(10);
      if (o.length > width) o = v.toExponential(5);
    } else if (mag === 10) o = v.toFixed(10).slice(0, 12);
    else {
      o = strip(v.toFixed(11));
      if (o.length > width || o === "0" || o === "-0") o = v.toPrecision(6);
    }
    return strip(stripExp(o.toUpperCase()));
  }

  function display(v, format) {
    if (typeof v !== "number") return v;
    return format === "0.00" ? v.toFixed(2) : general(v);
  }

  // Accepts a decimal comma: 140,5 -> 140.5 and 1.234,5 -> 1234.5.
  // A comma before a dot, or more than one comma, groups thousands: 1,234.5 -> 1234.5.
  function parse(typed) {
    const comma = typed.indexOf(",");
    const decimal = comma > typed.lastIndexOf(".") && comma === typed.lastIndexOf(",");
    return parseFloat(decimal
      ? typed.replace(/\./g, "").replace(",", ".")
      : typed.replace(/,/g, ""));
  }

  // --- sheet ----------------------------------------------------------------
  class Sheet {
    constructor(cells) {
      this.cells = {};
      for (const [a, c] of Object.entries(cells)) this.cells[a] = { ...c };
    }

    get(address) {
      const c = this.cells[address];
      return c ? c.value : "";
    }

    // What the edit box shows: the text as it was typed, or the raw value.
    input(address) {
      const { typed, value } = this.cells[address];
      return String(typed ?? value);
    }

    // Stores what was typed, then recalculates only the cells that depend on it.
    // Returns the addresses whose text may have changed.
    set(address, typed) {
      const cell = this.cells[address];
      const n = parse(typed);
      const value = Number.isNaN(n) ? typed : n;
      cell.typed = typed;
      if (value === cell.value) return [];
      cell.value = value;
      cell.text = display(value, cell.format);
      const dirty = this.dependents(address);
      const pending = new Set(dirty);
      const calc = (a) => {
        if (!pending.delete(a)) return;
        const c = this.cells[a];
        refsOf(c.formula).forEach(calc);
        try {
          c.value = evaluate(c.formula, (ref) => this.get(ref));
        } catch (e) {
          if (!(e instanceof CellError)) throw e;
          c.value = e.message;
        }
        c.text = display(c.value, c.format);
      };
      dirty.forEach(calc);
      return [address, ...dirty];
    }

    dependents(address, seen = new Set()) {
      for (const [a, c] of Object.entries(this.cells)) {
        if (c.formula && !seen.has(a) && refsOf(c.formula).includes(address)) {
          seen.add(a);
          this.dependents(a, seen);
        }
      }
      return [...seen];
    }
  }

  // --- page: click a cell to edit; Enter, Tab or clicking away saves --------
  // onChange(sheet) runs at the start and after every edit.
  function mount(cells, onChange = () => {}) {
    const sheet = new Sheet(cells);
    const textBox = (a) => document.querySelector(`[data-cell="${a}"] .excel-cell-content > *`);
    const show = (a) => {
      const div = document.createElement("div");
      div.textContent = sheet.cells[a].text;
      textBox(a).replaceWith(div);
    };

    function edit(td) {
      const a = td.dataset.cell;
      const input = document.createElement("input");
      input.type = "text";
      input.className = "form-control";
      input.value = sheet.input(a);
      textBox(a).replaceWith(input);
      td.classList.add("excel-cell-editing");
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
      input.addEventListener("blur", () => {
        td.classList.remove("excel-cell-editing");
        const changed = sheet.set(a, input.value);
        show(a);
        changed.forEach(show);
        onChange(sheet);
      }, { once: true });
    }

    document.querySelectorAll(".excel-cell-editable").forEach((td) =>
      td.addEventListener("click", () => {
        if (!td.classList.contains("excel-cell-editing")) edit(td);
      }));
    onChange(sheet);
  }

  const api = { Sheet, mount };
  if (typeof module !== "undefined") module.exports = api;
  else root.SheetEngine = api;
})(this);
