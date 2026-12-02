// FTHM demo data + client-side store.
//
// Loaded in every build, but only active when the server reports demo mode
// (config.js sets window.FTHM_DEMO_ENABLED). When active, app.js routes its whole
// data layer through window.FTHM_DEMO.api instead of the REST API: the example
// board below is the canonical content, a viewer's own additions and canvas live
// in their browser's localStorage, and the ONLY call that reaches the server is
// the sense-check, which posts the current board to /api/sense-check.
//
// This is placeholder content to show the format. Replace SLUG, PROJECT, and the
// BAKED array with your own board, then redeploy. See docs/ADAPT.md ("Content").
(function () {
  "use strict";

  var SLUG = "onboarding-redesign";

  var PROJECT = { slug: SLUG, name: "Onboarding redesign", createdAt: 0 };

  // Example board for a design team making sense of a new-user onboarding problem.
  // Entirely invented placeholder content: swap it for whatever your team is
  // trying to fathom. The four categories are signal / concept / question / watch.
  var BAKED = [
    // --- Signals: things worth noticing ---
    { category: "signal", title: "Half of new accounts never finish setup",
      note: "Funnel data shows about 50 percent of people who create an account drop off before completing the first-run setup, and most of them never return.",
      tags: ["analytics", "activation"], url: "" },
    { category: "signal", title: "Support tickets cluster on the import step",
      note: "The single biggest cluster of week-one support tickets is about importing existing data. People expect it to be automatic and it is not.",
      tags: ["support", "import"], url: "" },
    { category: "signal", title: "Users skip the product tour immediately",
      note: "Session recordings show most people dismiss the guided tour within the first few seconds and go straight to poking at the interface themselves.",
      tags: ["research", "tour"], url: "" },
    { category: "signal", title: "Teams that invite a colleague retain better",
      note: "Accounts that add a second teammate in the first week retain at roughly triple the rate of solo accounts. Correlation, not proven cause, yet.",
      tags: ["retention", "collaboration"], url: "" },

    // --- Core Concepts: the vocabulary the team is settling on ---
    { category: "concept", title: "Time to first value",
      note: "The moment a new user gets something real out of the product for the first time, not just when they finish signup. The thing we actually want to shorten.",
      tags: ["metric", "activation"], url: "" },
    { category: "concept", title: "Aha moment",
      note: "The specific action that reliably predicts a user sticking around. We think it is creating and sharing a first artifact, but that is still a hypothesis.",
      tags: ["activation", "hypothesis"], url: "" },
    { category: "concept", title: "Progressive disclosure",
      note: "Revealing features gradually as they become relevant instead of front-loading everything in setup. A possible alternative to the big upfront tour.",
      tags: ["design-pattern", "tour"], url: "" },

    // --- Open Questions: what nobody has answered yet ---
    { category: "question", title: "What is our real aha moment?",
      note: "We keep assuming it is first-artifact-shared, but we have not actually tested which early action best predicts retention. This gates most of the redesign.",
      tags: ["research", "activation"], url: "" },
    { category: "question", title: "Should import be required or optional?",
      note: "Import causes the most friction but may also drive the most value. Do we make it a gentle optional step, or lean in and make it the centerpiece of setup?",
      tags: ["import", "tradeoff"], url: "" },
    { category: "question", title: "Can we drive teammate invites without nagging?",
      note: "If adding a teammate predicts retention, how do we encourage it early without the pushy invite-wall pattern that people resent?",
      tags: ["collaboration", "ethics"], url: "" },

    // --- Watchlist: things to keep an eye on ---
    { category: "watch", title: "A competitor's new setup flow",
      note: "A competitor just shipped a notably shorter onboarding. Worth tearing down to see what they chose to cut and whether their activation changed.",
      tags: ["competitor", "teardown"], url: "" },
    { category: "watch", title: "Upcoming analytics instrumentation",
      note: "Engineering is adding event tracking next sprint that should finally let us measure time-to-first-value directly. Several open questions depend on it.",
      tags: ["analytics", "dependency"], url: "" }
  ].map(function (e, i) {
    return {
      id: "seed-" + (i + 1),
      project: SLUG,
      category: e.category,
      title: e.title,
      url: e.url || "",
      note: e.note,
      tags: e.tags || [],
      addedBy: "Example",
      createdAt: 1700000000000 + i * 1000
    };
  });

  // --- localStorage-backed per-viewer overlay -------------------------------
  var LS_LOCAL = "fthm-demo-local-entries";   // entries this viewer added
  var LS_HIDDEN = "fthm-demo-hidden-ids";     // ids this viewer removed
  var LS_PROJECTS = "fthm-demo-local-projects"; // fathoms this viewer started
  var LS_CANVAS = "fthm-demo-canvas";         // { slug: { nodes, edges, notes } }

  function readLS(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function writeLS(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function allProjects() {
    return [PROJECT].concat(readLS(LS_PROJECTS, []));
  }
  function entriesFor(slug) {
    var hidden = readLS(LS_HIDDEN, []);
    var baked = BAKED.filter(function (e) {
      return e.project === slug && hidden.indexOf(e.id) === -1;
    });
    var local = readLS(LS_LOCAL, []).filter(function (e) { return e.project === slug; });
    return baked.concat(local);
  }
  function slugify(name) {
    return String(name).toLowerCase().trim()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "fathom";
  }
  function rid(prefix) {
    return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // --- API router: same contract app.js expects from the REST API ----------
  // Everything is served from the baked board + localStorage, except the
  // sense-check, which posts the live board to the real server endpoint.
  function httpError(status, body) {
    var err = new Error((body && body.error) || ("HTTP " + status));
    err.status = status;
    err.body = body;
    return err;
  }

  function match(path, re) {
    var m = re.exec(path);
    return m ? m.slice(1).map(decodeURIComponent) : null;
  }

  async function senseCheck(slug) {
    var project = allProjects().filter(function (p) { return p.slug === slug; })[0];
    var res = await fetch("/api/sense-check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        projectName: project ? project.name : "this topic",
        entries: entriesFor(slug)
      })
    });
    var text = await res.text();
    var data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { data = text; } }
    if (!res.ok) throw httpError(res.status, data);
    return data;
  }

  async function demoApi(method, path, body) {
    var m;

    if (method === "GET" && path === "/projects") {
      return allProjects();
    }

    if (method === "POST" && path === "/projects") {
      var name = (body && body.name ? String(body.name) : "").trim();
      if (!name) throw httpError(400, { error: "name_required" });
      var slug = slugify(name);
      if (allProjects().some(function (p) { return p.slug === slug; })) {
        throw httpError(409, { error: "project_exists", slug: slug });
      }
      var projects = readLS(LS_PROJECTS, []);
      var created = { slug: slug, name: name, createdAt: Date.now() };
      projects.push(created);
      writeLS(LS_PROJECTS, projects);
      return created;
    }

    if ((m = match(path, /^\/projects\/([^/]+)\/entries$/))) {
      var pslug = m[0];
      if (method === "GET") return entriesFor(pslug);
      if (method === "POST") {
        var entry = {
          id: rid("local"),
          project: pslug,
          category: (body && body.category) || "signal",
          title: (body && body.title) || "",
          url: (body && body.url) || "",
          note: (body && body.note) || "",
          tags: (body && Array.isArray(body.tags)) ? body.tags : [],
          addedBy: (body && body.addedBy) || "",
          createdAt: Date.now()
        };
        var local = readLS(LS_LOCAL, []);
        local.push(entry);
        writeLS(LS_LOCAL, local);
        return entry;
      }
    }

    if ((m = match(path, /^\/entries\/([^/]+)$/)) && method === "DELETE") {
      var id = m[0];
      var localEntries = readLS(LS_LOCAL, []);
      var kept = localEntries.filter(function (e) { return e.id !== id; });
      if (kept.length !== localEntries.length) {
        writeLS(LS_LOCAL, kept);
      } else {
        var hidden = readLS(LS_HIDDEN, []);
        if (hidden.indexOf(id) === -1) { hidden.push(id); writeLS(LS_HIDDEN, hidden); }
      }
      return { ok: true };
    }

    if ((m = match(path, /^\/projects\/([^/]+)\/canvas$/))) {
      var cslug = m[0];
      var store = readLS(LS_CANVAS, {});
      if (method === "GET") {
        return store[cslug] || { nodes: [], edges: [], notes: {} };
      }
      if (method === "PUT") {
        store[cslug] = {
          nodes: (body && body.nodes) || [],
          edges: (body && body.edges) || [],
          notes: (body && body.notes) || {}
        };
        writeLS(LS_CANVAS, store);
        return { ok: true };
      }
    }

    if ((m = match(path, /^\/projects\/([^/]+)\/sense-check$/)) && method === "POST") {
      return senseCheck(m[0]);
    }

    throw httpError(404, { error: "not_found", detail: method + " " + path });
  }

  window.FTHM_DEMO = { enabled: !!window.FTHM_DEMO_ENABLED, api: demoApi };

  // Reveal the read-only demo banner only in demo mode. This script runs at the
  // end of <body>, so the element already exists.
  if (window.FTHM_DEMO.enabled) {
    var banner = document.getElementById("demo-banner");
    if (banner) banner.hidden = false;
  }
})();
