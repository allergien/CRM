/**
 * Real estate lead scoring and capacity-aware routing.
 * Works in Node.js and in a browser without dependencies or network access.
 */
(function (root) {
  "use strict";

  // Keep this offline snapshot in sync with lead-scoring/scoring-model.json.
  const defaultModel = {
    "model": "Real Estate Lead Scoring Example",
    "version": "1.0",
    "dimensions": {
      "intent": {
        "requested_property_details": 20,
        "requested_price_or_payment_plan": 15,
        "requested_appointment": 25
      },
      "engagement": {
        "answered_call": 10,
        "replied_whatsapp": 10,
        "opened_email": 5
      },
      "fit": {
        "budget_confirmed": 10,
        "purchase_timeline_under_90_days": 15
      }
    },
    "bands": {
      "hot": "60+",
      "warm": "30-59",
      "cold": "0-29"
    },
    "note": "Example framework only. Scoring weights should be calibrated against each company's historical CRM and sales data."
  };

  function freeze(value) {
    if (value && typeof value === "object") {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  }
  freeze(defaultModel);

  function compile(model = defaultModel) {
    const weights = new Map();
    for (const [group, entries] of Object.entries(model.dimensions)) {
      for (const [name, points] of Object.entries(entries)) {
        if (weights.has(name) || !Number.isSafeInteger(points) || points < 0) {
          throw new TypeError("Duplicate signal or invalid weight: " + name);
        }
        weights.set(name, { group, points });
      }
    }
    const maxScore = [...weights.values()].reduce((sum, item) => sum + item.points, 0);
    if (!maxScore || !Number.isSafeInteger(maxScore)) throw new RangeError("Invalid total points");
    const cold = /^0-(\d+)$/.exec(model.bands.cold);
    const warm = /^(\d+)-(\d+)$/.exec(model.bands.warm);
    const hot = /^(\d+)\+$/.exec(model.bands.hot);
    if (!cold || !warm || !hot || +cold[1] + 1 !== +warm[1] ||
        +warm[1] > +warm[2] || +warm[2] + 1 !== +hot[1] || +hot[1] > maxScore) {
      throw new RangeError("Bands must be contiguous, start at zero and be reachable");
    }

    function score(signals) {
      if (!Array.isArray(signals)) throw new TypeError("Expected an array of signal names");
      const reasons = [];
      let points = 0;
      for (const name of new Set(signals)) {
        const rule = weights.get(name);
        if (!rule) throw new RangeError("Unknown signal: " + String(name));
        reasons.push({ signal: name, group: rule.group, points: rule.points });
        points += rule.points;
      }
      const band = points >= +hot[1] ? "hot" : points >= +warm[1] ? "warm" : "cold";
      return { points, maxScore, band, reasons };
    }

    // Each roster entry describes one available or paused adviser.
    // Ties use input order. This function never changes the caller's roster.
    function route(signals, roster) {
      const result = score(signals);
      if (!Array.isArray(roster)) throw new TypeError("Expected an adviser array");
      const seen = new Set();
      let best = null;
      for (const agent of roster) {
        const { id, open, capacity, available } = agent;
        if (typeof id !== "string" || !id.trim() || seen.has(id) ||
            !Number.isSafeInteger(open) || open < 0 ||
            !Number.isSafeInteger(capacity) || capacity < 0 || typeof available !== "boolean") {
          throw new TypeError("Invalid adviser or duplicate id");
        }
        seen.add(id);
        if (!available || open >= capacity) continue;
        if (!best || open / capacity < best.open / best.capacity) best = agent;
      }
      const queue = { hot: "priority", warm: "follow-up", cold: "nurture" }[result.band];
      return { ...result, queue, owner: best ? best.id : null };
    }

    // Route urgent enquiries first, reserving one slot for each assignment.
    // Return decisions in the same order as the input, including overflow.
    function routeBatch(leads, roster) {
      const working = roster.map(agent => ({ ...agent }));
      const ranked = leads.map((signals, index) => ({ signals, index, points: score(signals).points }));
      ranked.sort((a, b) => b.points - a.points || a.index - b.index);
      const decisions = [];
      for (const { signals, index } of ranked) {
        const decision = route(signals, working);
        if (decision.owner !== null) working.find(a => a.id === decision.owner).open++;
        decisions[index] = decision;
      }
      return decisions;
    }

    return Object.freeze({ score, route, routeBatch });
  }

  const api = Object.freeze({ ...compile(), compile, defaultModel });
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LeadRouter = api;
})(globalThis);
