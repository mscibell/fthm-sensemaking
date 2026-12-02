(function () {
  "use strict";

  var CATEGORIES = [
    { key: "signal", label: "Signals", hint: "Links and reading worth sharing with the team", color: "var(--c-signal)",
      empty: "Nothing logged yet. Found something worth the team seeing? Add it above." },
    { key: "concept", label: "Core Concepts", hint: "Terms the team is building a shared definition for", color: "var(--c-concept)",
      empty: "No shared definitions yet. When a term starts meaning different things to different people, pin a working definition here." },
    { key: "question", label: "Open Questions", hint: "What the team does not understand yet", color: "var(--c-question)",
      empty: "No open questions logged. What is the thing nobody here can answer yet?" },
    { key: "watch", label: "Watchlist", hint: "People, labs, organizations, and papers worth tracking", color: "var(--c-watch)",
      empty: "Nothing flagged yet. Who or what should the team keep an eye on?" }
  ];

  var boardEl = document.getElementById("board");
  var statusBanner = document.getElementById("status-banner");
  var form = document.getElementById("add-form");
  var submitBtn = document.getElementById("submit-btn");
  var formHint = document.getElementById("form-hint");
  var toastEl = document.getElementById("toast");
  var projectSelect = document.getElementById("project-select");
  var newProjectBtn = document.getElementById("new-project-btn");
  var newProjectRow = document.getElementById("new-project-row");
  var newProjectName = document.getElementById("new-project-name");
  var createProjectBtn = document.getElementById("create-project-btn");
  var cancelProjectBtn = document.getElementById("cancel-project-btn");
  var fathomEmpty = document.getElementById("fathom-empty");
  var synthesisBtn = document.getElementById("synthesis-btn");
  var synthesisBody = document.getElementById("synthesis-body");
  var viewTabs = document.querySelectorAll(".view-tab");
  var viewBoardEl = document.getElementById("view-board");
  var viewCanvasEl = document.getElementById("view-canvas");
  var canvasTrayEl = document.getElementById("canvas-tray");
  var canvasInnerEl = document.getElementById("canvas-inner");
  var addNoteBtn = document.getElementById("add-note-btn");
  var connectBtn = document.getElementById("connect-btn");

  var canvasState = { nodes: [], edges: [], notes: {} };
  var connectMode = false;
  var connectFirstNodeId = null;
  var canvasSaveTimer = null;

  var selectedCategory = "signal";
  var boardFilter = "all";
  var serverAvailable = false;
  var canWrite = false;
  var currentProjectSlug = "";
  var pendingSelectSlug = "";
  var allEntries = [];
  var allProjects = [];
  var projectsSig = "";
  var pollTimer = null;
  var DEMO = !!(window.FTHM_DEMO && window.FTHM_DEMO.enabled);

  // --- identity -------------------------------------------------------------
  // Dev seam for identity. The backend resolves the user from the x-fthm-user
  // header (see src/lib/user.ts); set localStorage["fthm-dev-user"] to simulate
  // another person and confirm the canvas stays private per user. Replace this
  // with whatever your real auth puts in the browser once it is wired.
  function devUserId() {
    try { return localStorage.getItem("fthm-dev-user") || "dev-user"; } catch (e) { return "dev-user"; }
  }

  // --- API layer (replaces claude.use("db") / claude.use("sample")) --------
  async function api(method, path, body) {
    // Demo mode: serve the board from baked content + localStorage, and send only
    // the sense-check to the server. See public/demo-data.js.
    if (window.FTHM_DEMO && window.FTHM_DEMO.enabled) {
      return window.FTHM_DEMO.api(method, path, body);
    }
    var opts = { method: method, headers: { "x-fthm-user": devUserId() } };
    if (body !== undefined) {
      opts.headers["content-type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    var res = await fetch("/api" + path, opts);
    var text = await res.text();
    var data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!res.ok) {
      var err = new Error((data && data.error) || ("HTTP " + res.status));
      err.status = res.status;
      err.body = data;
      throw err;
    }
    return data;
  }

  // build empty column shells immediately so the page is complete at rest
  CATEGORIES.forEach(function (cat) {
    var col = document.createElement("div");
    col.className = "column";
    col.dataset.cat = cat.key;
    col.innerHTML =
      '<div class="column-head">' +
        '<div class="column-title-row">' +
          '<span class="column-title" style="color:' + cat.color + '">' + cat.label + '</span>' +
          '<span class="column-count" id="col-count-' + cat.key + '">0</span>' +
        '</div>' +
        '<div class="column-hint">' + cat.hint + '</div>' +
      '</div>' +
      '<div class="card-list" id="col-list-' + cat.key + '"></div>';
    boardEl.appendChild(col);
  });

  document.querySelectorAll("#category-select button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectedCategory = btn.dataset.cat;
      document.querySelectorAll("#category-select button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b === btn));
      });
    });
  });

  // Board category filter: the count pills double as a filter. "all" (default)
  // shows every column; picking one hides the other columns and spreads that
  // category's cards across the full width. Re-applied after every render, since
  // polling rebuilds the card lists but not the columns.
  function applyBoardFilter() {
    boardEl.querySelectorAll(".column").forEach(function (col) {
      col.hidden = boardFilter !== "all" && col.dataset.cat !== boardFilter;
    });
    boardEl.classList.toggle("is-filtered", boardFilter !== "all");
    document.querySelectorAll("#stats-row .stat-pill").forEach(function (p) {
      p.setAttribute("aria-pressed", String(p.dataset.filter === boardFilter));
    });
  }

  // FLIP shuffle: measure cards before the filter changes, let the layout reflow,
  // then play each surviving card from its old spot to its new one so they appear
  // to slide into place. Cards entering or leaving the view just fade. Only used
  // on an explicit pill click; the poll's re-render stays instant.
  function animateBoardFilter(nextFilter) {
    var reduce = false;
    try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    if (reduce) { boardFilter = nextFilter; applyBoardFilter(); return; }

    var before = new Map();
    boardEl.querySelectorAll(".card").forEach(function (c) {
      var r = c.getBoundingClientRect();
      if (r.width) before.set(c, r);
    });

    boardFilter = nextFilter;
    applyBoardFilter();

    var moving = [];
    boardEl.querySelectorAll(".card").forEach(function (c) {
      var r = c.getBoundingClientRect();
      if (!r.width) return;
      var f = before.get(c);
      c.style.willChange = "transform";
      if (f) {
        var dx = f.left - r.left;
        var dy = f.top - r.top;
        if (dx || dy) { c.style.transition = "none"; c.style.transform = "translate(" + dx + "px," + dy + "px)"; }
      } else {
        c.style.transition = "none";
        c.style.transform = "scale(0.97)";
        c.style.opacity = "0";
      }
      moving.push(c);
    });

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        moving.forEach(function (c) {
          c.style.transition = "transform 340ms cubic-bezier(0.2,0.7,0.2,1), opacity 220ms ease";
          c.style.transform = "";
          c.style.opacity = "";
        });
      });
    });
    setTimeout(function () {
      moving.forEach(function (c) {
        c.style.transition = ""; c.style.transform = ""; c.style.opacity = ""; c.style.willChange = "";
      });
    }, 420);
  }

  document.querySelectorAll("#stats-row .stat-pill").forEach(function (pill) {
    pill.addEventListener("click", function () {
      var next = pill.dataset.filter || "all";
      if (next === boardFilter) return;
      animateBoardFilter(next);
    });
  });

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  function showBanner(msg, isError) {
    statusBanner.textContent = msg;
    statusBanner.hidden = false;
    statusBanner.classList.toggle("error", !!isError);
  }

  function hideBanner() {
    statusBanner.hidden = true;
  }

  function setWritable(on) {
    canWrite = on && !!currentProjectSlug;
    submitBtn.disabled = !canWrite;
    if (!on) {
      formHint.textContent = "Cannot reach the server right now. Changes will not be saved.";
    } else if (!currentProjectSlug) {
      formHint.textContent = "Pick or start a problem space above before adding entries.";
    } else {
      formHint.textContent = "Visible to everyone with access to this board.";
    }
  }
  setWritable(false);
  newProjectBtn.disabled = true;
  synthesisBtn.disabled = true;

  function formatDate(ts) {
    if (!ts) return "";
    try {
      var d = new Date(ts);
      return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    } catch (e) { return ""; }
  }

  function isSafeUrl(u) {
    // http(s) for public links, file:// for links to a source doc on the
    // author's own machine (those are broken for other viewers by design; we do
    // not host the files).
    return typeof u === "string" && /^(https?|file):\/\//i.test(u);
  }

  function buildCard(entry) {
    var cat = CATEGORIES.filter(function (c) { return c.key === entry.category; })[0] || CATEGORIES[0];
    var card = document.createElement("div");
    card.className = "card";
    card.style.setProperty("--cat-color", cat.color);

    var title = document.createElement("p");
    title.className = "card-title";
    title.textContent = entry.title || "Untitled";
    card.appendChild(title);

    if (isSafeUrl(entry.url)) {
      var link = document.createElement("a");
      link.className = "card-link";
      link.href = entry.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      if (/^file:\/\//i.test(entry.url)) {
        // Show just the filename; the full local path goes in the tooltip.
        var decoded = decodeURIComponent(entry.url);
        link.textContent = decoded.split("/").pop();
        link.title = decoded;
        link.classList.add("card-link-file");
      } else {
        link.textContent = entry.url;
      }
      card.appendChild(link);
    }

    if (entry.note) {
      var note = document.createElement("p");
      note.className = "card-note";
      note.textContent = entry.note;
      card.appendChild(note);
    }

    if (Array.isArray(entry.tags) && entry.tags.length) {
      var tagsRow = document.createElement("div");
      tagsRow.className = "card-tags";
      entry.tags.forEach(function (t) {
        if (!t) return;
        var chip = document.createElement("span");
        chip.className = "tag-chip";
        chip.textContent = t;
        tagsRow.appendChild(chip);
      });
      card.appendChild(tagsRow);
    }

    var meta = document.createElement("div");
    meta.className = "card-meta";
    var left = document.createElement("span");
    left.textContent = entry.addedBy ? entry.addedBy : "anonymous";
    var right = document.createElement("span");
    right.textContent = formatDate(entry.createdAt);
    meta.appendChild(left);
    meta.appendChild(right);
    card.appendChild(meta);

    return card;
  }

  function renderBoard(entries) {
    var total = 0;
    CATEGORIES.forEach(function (cat) {
      var list = entries
        .filter(function (e) { return e && e.category === cat.key; })
        .sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });

      var listEl = document.getElementById("col-list-" + cat.key);
      listEl.innerHTML = "";
      if (list.length === 0) {
        var empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = cat.empty;
        listEl.appendChild(empty);
      } else {
        list.forEach(function (entry) { listEl.appendChild(buildCard(entry)); });
      }
      total += list.length;
      document.getElementById("col-count-" + cat.key).textContent = String(list.length);
      var statEl = document.getElementById("count-" + cat.key);
      if (statEl) statEl.textContent = String(list.length);
    });
    var allEl = document.getElementById("count-all");
    if (allEl) allEl.textContent = String(total);
    applyBoardFilter();
  }

  function renderForCurrentProject() {
    var filtered = currentProjectSlug
      ? allEntries.filter(function (e) { return e && e.project === currentProjectSlug; })
      : [];
    renderBoard(filtered);
  }

  renderBoard([]);

  function renderProjectOptions() {
    var sorted = allProjects.slice().sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
    projectSelect.innerHTML = "";

    if (sorted.length === 0) {
      fathomEmpty.hidden = false;
      currentProjectSlug = "";
      setWritable(serverAvailable);
      renderForCurrentProject();
      return;
    }
    fathomEmpty.hidden = true;

    sorted.forEach(function (p) {
      var opt = document.createElement("option");
      opt.value = p.slug;
      opt.textContent = p.name || p.slug;
      projectSelect.appendChild(opt);
    });

    var target = "";
    if (pendingSelectSlug && sorted.some(function (p) { return p.slug === pendingSelectSlug; })) {
      target = pendingSelectSlug;
      pendingSelectSlug = "";
    } else if (currentProjectSlug && sorted.some(function (p) { return p.slug === currentProjectSlug; })) {
      target = currentProjectSlug;
    } else {
      var saved = "";
      try { saved = localStorage.getItem("fthm-last-project") || ""; } catch (e) {}
      target = sorted.some(function (p) { return p.slug === saved; }) ? saved : sorted[0].slug;
    }

    currentProjectSlug = target;
    projectSelect.value = target;
    setWritable(serverAvailable);
  }

  // Loads the fathom list. Returns true if the set of fathoms changed, so the
  // poll can avoid rebuilding the picker when nothing is new.
  async function loadProjects() {
    var docs = await api("GET", "/projects");
    var next = docs.map(function (d) { return { slug: d.slug, name: d.name, createdAt: d.createdAt }; });
    var sig = next.map(function (p) { return p.slug; }).join("|");
    var changed = sig !== projectsSig;
    projectsSig = sig;
    allProjects = next;
    if (changed) renderProjectOptions();
    return changed;
  }

  async function loadEntries() {
    if (!currentProjectSlug) {
      allEntries = [];
      renderForCurrentProject();
      return;
    }
    var docs = await api("GET", "/projects/" + encodeURIComponent(currentProjectSlug) + "/entries");
    allEntries = Array.isArray(docs) ? docs : [];
    renderForCurrentProject();
    if (viewCanvasEl && !viewCanvasEl.hidden) renderCanvas();
  }

  function selectProject(slug) {
    currentProjectSlug = slug;
    try { localStorage.setItem("fthm-last-project", slug); } catch (e) {}
    projectSelect.value = slug;
    setWritable(serverAvailable);
    loadEntries();
    if (viewCanvasEl && !viewCanvasEl.hidden) loadCanvasForProject();
  }

  projectSelect.addEventListener("change", function () {
    selectProject(projectSelect.value);
  });

  viewTabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      viewTabs.forEach(function (t) { t.setAttribute("aria-selected", String(t === tab)); });
      var v = tab.dataset.view;
      viewBoardEl.hidden = v !== "board";
      viewCanvasEl.hidden = v !== "canvas";
      if (v === "canvas") loadCanvasForProject();
    });
  });

  newProjectBtn.addEventListener("click", function () {
    if (DEMO) { showToast("Read-only demo"); return; }
    newProjectRow.hidden = !newProjectRow.hidden;
    if (!newProjectRow.hidden) newProjectName.focus();
  });
  cancelProjectBtn.addEventListener("click", function () {
    newProjectRow.hidden = true;
    newProjectName.value = "";
  });
  createProjectBtn.addEventListener("click", async function () {
    if (!serverAvailable) return;
    var name = newProjectName.value.trim();
    if (!name) return;
    createProjectBtn.disabled = true;
    try {
      var created = await api("POST", "/projects", { name: name });
      pendingSelectSlug = created.slug;
      newProjectName.value = "";
      newProjectRow.hidden = true;
      showToast("Started fathoming " + name);
      await loadProjects();
      await loadEntries();
    } catch (err) {
      if (err.status === 409 && err.body && err.body.slug) {
        newProjectName.value = "";
        newProjectRow.hidden = true;
        showToast("That fathom already exists. Switching to it.");
        await loadProjects();
        selectProject(err.body.slug);
      } else {
        showToast("Could not create that problem space. Please try again.");
      }
    } finally {
      createProjectBtn.disabled = false;
    }
  });

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!canWrite || !currentProjectSlug) return;

    var title = document.getElementById("f-title").value.trim();
    if (!title) return;

    var url = document.getElementById("f-url").value.trim();
    var note = document.getElementById("f-note").value.trim();
    var tagsRaw = document.getElementById("f-tags").value.trim();
    var name = document.getElementById("f-name").value.trim();
    var tags = tagsRaw ? tagsRaw.split(",").map(function (t) { return t.trim(); }).filter(Boolean) : [];

    submitBtn.disabled = true;
    try {
      await api("POST", "/projects/" + encodeURIComponent(currentProjectSlug) + "/entries", {
        category: selectedCategory,
        title: title,
        url: url,
        note: note,
        tags: tags,
        addedBy: name
      });
      document.getElementById("f-title").value = "";
      document.getElementById("f-url").value = "";
      document.getElementById("f-note").value = "";
      document.getElementById("f-tags").value = "";
      try { localStorage.setItem("fthm-board-name", name); } catch (e) {}
      var label = (CATEGORIES.filter(function (c) { return c.key === selectedCategory; })[0] || {}).label;
      showToast("Added to " + label);
      await loadEntries();
    } catch (err) {
      showToast("Could not save that entry. Please try again.");
    } finally {
      submitBtn.disabled = !canWrite;
    }
  });

  try {
    var savedName = localStorage.getItem("fthm-board-name");
    if (savedName) document.getElementById("f-name").value = savedName;
  } catch (e) {}

  synthesisBtn.addEventListener("click", async function () {
    if (!serverAvailable) {
      synthesisBody.hidden = false;
      synthesisBody.textContent = "Cannot reach the server right now. Try again in a moment.";
      return;
    }
    if (!currentProjectSlug) {
      synthesisBody.hidden = false;
      synthesisBody.textContent = "Pick or start a problem space first.";
      return;
    }

    var entries = allEntries.filter(function (e) { return e && e.project === currentProjectSlug; });
    if (!entries.length) {
      synthesisBody.hidden = false;
      synthesisBody.textContent = "Nothing on this board yet to read a pattern from. Add a few signals or concepts first.";
      return;
    }

    synthesisBtn.disabled = true;
    synthesisBody.hidden = false;
    synthesisBody.textContent = "Thinking...";

    try {
      var res = await api("POST", "/projects/" + encodeURIComponent(currentProjectSlug) + "/sense-check");
      synthesisBody.textContent = (res && res.text) ? res.text : "No synthesis came back. Try again.";
    } catch (err) {
      if (err.status === 503) {
        synthesisBody.textContent = "The sense check is not set up yet. The model gateway needs to be configured on the server.";
      } else if (err.status === 429) {
        synthesisBody.textContent = "Getting rate limited right now. Try again in a moment.";
      } else {
        var detail = err.body && err.body.detail ? err.body.detail : "";
        synthesisBody.textContent = detail
          ? "Could not generate a synthesis: " + detail
          : "Could not generate a synthesis just now. Try again.";
      }
    } finally {
      synthesisBtn.disabled = false;
    }
  });

  // --- canvas (private per user; persisted via the canvas endpoints) --------
  async function loadCanvasForProject() {
    canvasState = { nodes: [], edges: [], notes: {} };
    if (serverAvailable && currentProjectSlug) {
      try {
        var data = await api("GET", "/projects/" + encodeURIComponent(currentProjectSlug) + "/canvas");
        if (data && typeof data === "object") {
          canvasState.nodes = Array.isArray(data.nodes) ? data.nodes : [];
          canvasState.edges = Array.isArray(data.edges) ? data.edges : [];
          canvasState.notes = (data.notes && typeof data.notes === "object") ? data.notes : {};
        }
      } catch (e) {
        // no saved canvas yet for this project; start blank
      }
    }
    connectMode = false;
    connectFirstNodeId = null;
    connectBtn.setAttribute("aria-pressed", "false");
    connectBtn.textContent = "Connect";
    renderCanvas();
  }

  function scheduleSaveCanvas() {
    clearTimeout(canvasSaveTimer);
    canvasSaveTimer = setTimeout(doSaveCanvas, 500);
  }

  async function doSaveCanvas() {
    if (!serverAvailable || !currentProjectSlug) return;
    try {
      await api("PUT", "/projects/" + encodeURIComponent(currentProjectSlug) + "/canvas", {
        nodes: canvasState.nodes,
        edges: canvasState.edges,
        notes: canvasState.notes
      });
    } catch (e) {
      // private per-viewer data; a failed save here is quiet, next edit retries
    }
  }

  function cardById(cardId) {
    return allEntries.filter(function (e) { return e && e.id === cardId; })[0];
  }

  function nextOpenSlot() {
    var count = canvasState.nodes.length;
    var col = count % 6, row = Math.floor(count / 6);
    return { x: 20 + col * 220, y: 20 + row * 150 };
  }

  function renderCanvasTray() {
    canvasTrayEl.innerHTML = "";
    var placedIds = canvasState.nodes
      .filter(function (n) { return n.type === "card"; })
      .map(function (n) { return n.cardId; });
    var projectEntries = currentProjectSlug
      ? allEntries.filter(function (e) { return e && e.project === currentProjectSlug; })
      : [];
    var unplaced = projectEntries.filter(function (e) { return placedIds.indexOf(e.id) === -1; });

    if (!unplaced.length) {
      var msg = document.createElement("span");
      msg.className = "tray-empty";
      msg.textContent = projectEntries.length
        ? "All cards from the board are on the canvas."
        : "No cards in this fathom yet. Add some on the Board tab first.";
      canvasTrayEl.appendChild(msg);
      return;
    }

    unplaced.forEach(function (entry) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tray-chip";
      var cat = CATEGORIES.filter(function (c) { return c.key === entry.category; })[0] || CATEGORIES[0];
      chip.style.setProperty("--cat-color", cat.color);
      chip.textContent = entry.title || "Untitled";
      chip.addEventListener("click", function () { addCardToCanvas(entry.id); });
      canvasTrayEl.appendChild(chip);
    });
  }

  function addCardToCanvas(cardId) {
    var pos = nextOpenSlot();
    canvasState.nodes.push({ id: "card:" + cardId, type: "card", cardId: cardId, x: pos.x, y: pos.y });
    renderCanvas();
    scheduleSaveCanvas();
  }

  function addNote() {
    if (!serverAvailable || !currentProjectSlug) return;
    var id = "note:n_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var pos = nextOpenSlot();
    canvasState.nodes.push({ id: id, type: "note", x: pos.x, y: pos.y });
    canvasState.notes[id] = { text: "" };
    renderCanvas();
    scheduleSaveCanvas();
    setTimeout(function () {
      var el = canvasInnerEl.querySelector('[data-node-id="' + id + '"] textarea');
      if (el) el.focus();
    }, 30);
  }

  function removeNode(nodeId) {
    canvasState.nodes = canvasState.nodes.filter(function (n) { return n.id !== nodeId; });
    canvasState.edges = canvasState.edges.filter(function (e) { return e.from !== nodeId && e.to !== nodeId; });
    if (nodeId.indexOf("note:") === 0) delete canvasState.notes[nodeId];
    if (connectFirstNodeId === nodeId) connectFirstNodeId = null;
    renderCanvas();
    scheduleSaveCanvas();
  }

  function handleConnectClick(nodeId) {
    if (!connectFirstNodeId) {
      connectFirstNodeId = nodeId;
      renderCanvas();
      return;
    }
    if (connectFirstNodeId === nodeId) {
      connectFirstNodeId = null;
      renderCanvas();
      return;
    }
    canvasState.edges.push({ id: "edge_" + Date.now().toString(36), from: connectFirstNodeId, to: nodeId });
    connectFirstNodeId = null;
    renderCanvas();
    scheduleSaveCanvas();
  }

  function startDrag(ev, nodeId) {
    if (connectMode) return;
    var el = ev.currentTarget;
    var node = canvasState.nodes.filter(function (n) { return n.id === nodeId; })[0];
    if (!node) return;
    var startX = ev.clientX, startY = ev.clientY;
    var originX = node.x, originY = node.y;
    var moved = false;
    try { el.setPointerCapture(ev.pointerId); } catch (e) {}

    function onMove(mEv) {
      moved = true;
      node.x = Math.max(0, originX + (mEv.clientX - startX));
      node.y = Math.max(0, originY + (mEv.clientY - startY));
      el.style.left = node.x + "px";
      el.style.top = node.y + "px";
      drawLines();
    }
    function onUp() {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      if (moved) scheduleSaveCanvas();
    }
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  }

  function drawLines() {
    var svg = document.getElementById("canvas-lines");
    if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var innerRect = canvasInnerEl.getBoundingClientRect();
    canvasState.edges.forEach(function (edge) {
      var a = canvasInnerEl.querySelector('[data-node-id="' + edge.from + '"]');
      var b = canvasInnerEl.querySelector('[data-node-id="' + edge.to + '"]');
      if (!a || !b) return;
      var ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
      var line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", ar.left - innerRect.left + ar.width / 2);
      line.setAttribute("y1", ar.top - innerRect.top + ar.height / 2);
      line.setAttribute("x2", br.left - innerRect.left + br.width / 2);
      line.setAttribute("y2", br.top - innerRect.top + br.height / 2);
      line.setAttribute("class", "canvas-edge-line");
      svg.appendChild(line);
    });
  }

  function renderCanvas() {
    renderCanvasTray();
    canvasInnerEl.innerHTML = '<svg class="canvas-lines" id="canvas-lines"></svg>';

    canvasState.nodes.forEach(function (node) {
      var el = document.createElement("div");
      el.dataset.nodeId = node.id;
      el.style.left = node.x + "px";
      el.style.top = node.y + "px";

      if (node.type === "card") {
        var entry = cardById(node.cardId);
        el.className = "canvas-node canvas-node-card";
        if (!entry) el.classList.add("canvas-node-missing");
        var cat = entry ? (CATEGORIES.filter(function (c) { return c.key === entry.category; })[0] || CATEGORIES[0]) : null;
        if (cat) el.style.setProperty("--cat-color", cat.color);
        var title = document.createElement("p");
        title.className = "canvas-node-title";
        title.textContent = entry ? entry.title : "Removed from board";
        el.appendChild(title);
        // Collapsed to the headline by default; the note shows only when the
        // node is expanded, so cards stay small and draggable with a full board.
        if (entry && entry.note && node.expanded) {
          var note = document.createElement("p");
          note.className = "canvas-node-note";
          note.textContent = entry.note;
          el.appendChild(note);
        }
        if (entry && entry.note) {
          var expandBtn = document.createElement("button");
          expandBtn.type = "button";
          expandBtn.className = "canvas-node-expand";
          expandBtn.setAttribute("aria-label", node.expanded ? "Collapse card" : "Expand card");
          expandBtn.textContent = node.expanded ? "▾ Less" : "▸ More";
          expandBtn.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
          expandBtn.addEventListener("click", function (ev) {
            ev.stopPropagation();
            node.expanded = !node.expanded;
            renderCanvas();
            scheduleSaveCanvas();
          });
          el.appendChild(expandBtn);
        }
      } else {
        el.className = "canvas-node canvas-node-note-type";
        var ta = document.createElement("textarea");
        ta.value = (canvasState.notes[node.id] && canvasState.notes[node.id].text) || "";
        ta.placeholder = "Write a note";
        ta.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
        ta.addEventListener("input", function () {
          canvasState.notes[node.id] = canvasState.notes[node.id] || {};
          canvasState.notes[node.id].text = ta.value;
          scheduleSaveCanvas();
        });
        el.appendChild(ta);
      }

      if (connectFirstNodeId === node.id) el.classList.add("node-highlight");

      var removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "canvas-node-remove";
      removeBtn.setAttribute("aria-label", "Remove from canvas");
      removeBtn.textContent = "×";
      removeBtn.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
      removeBtn.addEventListener("click", function () { removeNode(node.id); });
      el.appendChild(removeBtn);

      el.addEventListener("pointerdown", function (ev) {
        if (ev.target.closest(".canvas-node-remove") || ev.target.closest("textarea")) return;
        startDrag(ev, node.id);
      });
      el.addEventListener("click", function (ev) {
        if (!connectMode) return;
        if (ev.target.closest(".canvas-node-remove")) return;
        handleConnectClick(node.id);
      });

      canvasInnerEl.appendChild(el);
    });

    drawLines();
  }

  addNoteBtn.addEventListener("click", addNote);
  connectBtn.addEventListener("click", function () {
    connectMode = !connectMode;
    connectFirstNodeId = null;
    connectBtn.setAttribute("aria-pressed", String(connectMode));
    connectBtn.textContent = connectMode ? "Click two cards to link" : "Connect";
    renderCanvas();
  });

  // --- live-ish sync --------------------------------------------------------
  // The artifact used onSnapshot. Here we load on start, refetch after our own
  // writes, and poll gently while the board is visible so other people's new
  // entries show up. Websockets can replace this later (HANDOFF phase 8).
  function startPolling() {
    stopPolling();
    pollTimer = setInterval(function () {
      if (document.hidden || !serverAvailable) return;
      if (viewBoardEl.hidden) return; // leave the canvas undisturbed while in use
      loadProjects().catch(function () {});
      loadEntries().catch(function () {});
    }, 12000);
  }
  function stopPolling() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  async function init() {
    try {
      await loadProjects();
      serverAvailable = true;
      hideBanner();
      if (DEMO) {
        newProjectBtn.title = "Read-only demo";
        newProjectBtn.setAttribute("aria-disabled", "true");
        newProjectBtn.classList.add("is-locked");
      } else {
        newProjectBtn.disabled = false;
      }
      synthesisBtn.disabled = false;
      setWritable(true);
      await loadEntries();
      startPolling();
    } catch (e) {
      serverAvailable = false;
      showBanner("Could not reach the FTHM server. Reload to try again.", true);
      setWritable(false);
    }
  }

  init();
})();

