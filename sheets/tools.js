// Slitting Plan page: draws the sheet, hides empty boxes, adds notes and Slack.
// Talks to app.py with Streamlit's component messages.
(function () {
  const $ = (id) => document.getElementById(id);
  const MIN_WIDTH = 1040;
  const notes = $("notes");
  let waitingFor = null, ready = false, ownCss = "";

  const tell = (type, data) =>
    window.parent.postMessage({ isStreamlitMessage: true, type, ...data }, "*");

  function status(text, bad) {
    $("status").textContent = text;
    $("status").classList.toggle("bad", !!bad);
  }

  // The two rows of weight boxes: column pairs, and the rows each box covers.
  const BOX_COLUMNS = ["GH", "IJ", "KL", "MN"];
  const BOX_ROWS = [[8, 9, 10], [12, 13, 14]];

  // Shows only the boxes that have a width. Neighbours share a line, so a line
  // goes away only when the boxes on both sides of it are hidden.
  function drawBoxes(sheet) {
    const td = (column, row) => document.querySelector(`[data-cell="${column}${row}"]`);
    for (const rows of BOX_ROWS) {
      const [top, width, bottom] = rows;
      const used = BOX_COLUMNS.map(([column]) => sheet.get(column + width) !== 0);
      BOX_COLUMNS.forEach(([left, right], i) => {
        for (const row of rows) {
          td(left, row).classList.toggle("unused", !used[i]);
          td(right, row).classList.toggle("unused", !used[i]);
          td(left, row).classList.toggle("no-left", !used[i] && !used[i - 1]);
          td(right, row).classList.toggle("no-right", !used[i] && !used[i + 1]);
        }
        for (const column of [left, right]) {
          td(column, top - 1).classList.toggle("no-bottom", !used[i]);
          td(column, top).classList.toggle("no-top", !used[i]);
          td(column, bottom).classList.toggle("no-bottom", !used[i]);
          td(column, bottom + 1)?.classList.toggle("no-top", !used[i]);
        }
      });
      // The Width and Weight labels, when the whole row is empty.
      const empty = !used.includes(true);
      for (const row of rows) {
        td("F", row).classList.toggle("unused", empty);
        td("E", row).classList.toggle("no-right", empty);
        for (const side of ["top", "right", "bottom", "left"])
          td("F", row).classList.toggle("no-" + side, empty);
      }
      td("F", bottom + 1)?.classList.toggle("no-top", empty);
      td("F", top).classList.toggle("no-right", !used[0]);
    }
  }

  function updateNotes() {
    notes.style.height = "auto";
    notes.style.height = notes.scrollHeight + 2 + "px";
    document.querySelector(".notes-text").textContent = notes.value;
    document.querySelector(".notes").classList.toggle("empty", !notes.value.trim());
  }

  function build(args) {
    $("sheet-css").textContent = args.css;
    document.querySelector("h1.title").textContent = args.title;
    $("table").innerHTML = args.table;
    SheetEngine.mount(args.cells, drawBoxes);
    updateNotes();
    new ResizeObserver(() =>
      tell("streamlit:setFrameHeight", { height: document.body.offsetHeight })
    ).observe(document.body);
  }

  // Draws the page (without the button) into a PNG, always at least desktop width.
  async function picture() {
    ownCss = ownCss || (await (await fetch("tools.css")).text());
    const body = document.createElement("body");
    body.className = "body picture";
    const style = document.createElement("style");
    style.textContent = $("sheet-css").textContent + ownCss;
    body.append(style, $("page").cloneNode(true));

    const probe = document.createElement("div");
    probe.className = "picture";
    probe.style.cssText = `position:absolute;left:-9999px;top:0;width:${MIN_WIDTH}px`;
    probe.append($("page").cloneNode(true));
    document.body.append(probe);
    const width = Math.max(MIN_WIDTH, probe.querySelector("table").offsetWidth + 30);
    probe.style.width = width + "px";
    const height = Math.ceil(probe.offsetHeight) + 40;
    probe.remove();

    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(body)}</foreignObject></svg>`;
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    const g = canvas.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.scale(2, 2);
    g.drawImage(img, 0, 0);
    return canvas.toDataURL("image/png");
  }

  notes.addEventListener("input", updateNotes);
  window.addEventListener("resize", updateNotes);
  $("slack").addEventListener("click", async () => {
    $("slack").disabled = true;
    status("Sending…");
    try {
      const image = await picture();
      waitingFor = String(Date.now());
      tell("streamlit:setComponentValue", {
        dataType: "json",
        value: { id: waitingFor, image },
      });
    } catch (e) {
      $("slack").disabled = false;
      status("The picture could not be made. Try again.", true);
    }
  });

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.data.type !== "streamlit:render") return;
    const { args } = event.data;
    if (!ready) {
      ready = true;
      build(args);
    }
    if (args.result && args.result.id === waitingFor) {
      waitingFor = null;
      $("slack").disabled = false;
      status(args.result.text, !args.result.ok);
    }
  });
  tell("streamlit:componentReady", { apiVersion: 1 });
})();
