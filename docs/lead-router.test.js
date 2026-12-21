"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { score, route, routeBatch, compile, defaultModel } = require("./lead-router.js");
const model = require("../lead-scoring/scoring-model.json");

const visit = "requested_appointment";
const price = "requested_price_or_payment_plan";
const details = "requested_property_details";
const email = "opened_email";
const hot = [visit, price, details];
const team = [
  { id: "A", open: 3, capacity: 4, available: true },
  { id: "B", open: 4, capacity: 8, available: true }
];

test("the browser model matches the repository's JSON file", () => {
  assert.deepEqual(defaultModel, model);
});

test("all 256 signal combinations match the reference model", () => {
  const entries = Object.values(model.dimensions).flatMap(group => Object.entries(group));
  assert.equal(entries.length, 8);
  for (let mask = 0; mask < 2 ** entries.length; mask++) {
    const chosen = entries.filter((_, i) => mask & (1 << i));
    const total = chosen.reduce((sum, [, value]) => sum + value, 0);
    const decision = score(chosen.map(([key]) => key));
    assert.equal(decision.points, total);
    assert.equal(decision.maxScore, 110);
    assert.equal(decision.band, total < 30 ? "cold" : total < 60 ? "warm" : "hot");
    assert.equal(decision.reasons.length, chosen.length);
  }
});

test("repeated events count only once and unknown events fail", () => {
  assert.equal(score([visit, visit, email]).points, 30);
  assert.throws(() => score(["unknown"]), RangeError);
  assert.throws(() => score("opened_email"), TypeError);
});

test("custom weights and bands are validated and isolated", () => {
  const custom = structuredClone(model);
  custom.dimensions.intent.requested_appointment = 40;
  custom.bands = { cold: "0-19", warm: "20-39", hot: "40+" };
  assert.equal(compile(custom).score([visit]).band, "hot");
  assert.equal(score([visit]).band, "cold");
  custom.bands.warm = "21-39";
  assert.throws(() => compile(custom), RangeError);
  custom.dimensions.fit.opened_email = 5;
  assert.throws(() => compile(custom), TypeError);
});

test("queues include both threshold values", () => {
  assert.equal(route([visit], team).queue, "nurture");
  assert.equal(route([visit, email], team).queue, "follow-up");
  assert.equal(route(hot, team).queue, "priority");
});

test("relative load wins and ties are stable", () => {
  assert.equal(route(hot, team).owner, "B");
  assert.equal(route(hot, [team[0], { ...team[1], open: 6 }]).owner, "A");
});

test("paused, full and zero-capacity advisers are skipped", () => {
  assert.equal(route(hot, [{ ...team[1], available: false }, team[0]]).owner, "A");
  assert.equal(route(hot, [{ ...team[0], open: 4 }, { ...team[1], capacity: 0 }]).owner, null);
  assert.equal(route(hot, []).owner, null);
});

test("rejects invalid counts and duplicate adviser identifiers", () => {
  assert.throws(() => route([], [{ ...team[0], open: -1 }]), TypeError);
  assert.throws(() => route([], [team[0], team[0]]), TypeError);
});

test("batch reserves the last slot for the hottest lead and keeps input order", () => {
  const input = [[], hot, [email]];
  const original = structuredClone(team);
  const result = routeBatch(input, [team[0]]);
  assert.deepEqual(result.map(item => item.owner), [null, "A", null]);
  assert.deepEqual(result.map(item => item.points), [0, 60, 5]);
  assert.deepEqual(team, original);
});

test("the batch never overbooks and preserves ties", () => {
  assert.deepEqual(routeBatch(Array(6).fill(hot), team).map(item => item.owner),
    ["B", "B", "A", "B", "B", null]);
});
