// Slitting Plan page: draws the sheet, then adds notes, Print and Slack.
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
    SheetEngine.mount(args.cells);
    for (const name of args.channels) $("channel").add(new Option("#" + name, name));
    $("channel").hidden = args.channels.length < 2;
    updateNotes();
    new ResizeObserver(() =>
      tell("streamlit:setFrameHeight", { height: document.body.offsetHeight })
    ).observe(document.body);
  }

  // Draws the page (without the buttons) into a PNG, always at least desktop width.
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
  $("print").addEventListener("click", () => window.print());
  $("slack").addEventListener("click", async () => {
    $("slack").disabled = true;
    status("Sending…");
    try {
      const image = await picture();
      waitingFor = String(Date.now());
      tell("streamlit:setComponentValue", {
        dataType: "json",
        value: { id: waitingFor, image, channel: $("channel").value },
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
