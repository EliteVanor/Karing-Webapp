import { test } from "node:test";
import assert from "node:assert/strict";
import { withRetry, loadForPage } from "../../public/js/load.js";

const noWait = async () => {};

test("withRetry returns the first success", async () => {
  let calls = 0;
  const value = await withRetry(async () => { calls++; if (calls < 3) throw new Error("net"); return "ok"; }, { attempts: 3, wait: noWait });
  assert.equal(value, "ok");
  assert.equal(calls, 3);
});

test("withRetry rethrows the last error after the last attempt", async () => {
  let calls = 0;
  await assert.rejects(withRetry(async () => { calls++; throw new Error(`fail ${calls}`); }, { attempts: 2, wait: noWait }), /fail 2/);
  assert.equal(calls, 2);
});

test("withRetry waits longer before each new attempt", async () => {
  const waits = [];
  await assert.rejects(withRetry(async () => { throw new Error("x"); }, { attempts: 3, delayMs: 100, wait: async (ms) => waits.push(ms) }));
  assert.deepEqual(waits, [100, 200]);
});

const memoryStore = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k), data };
};

test("loadForPage returns the module and clears the reload mark", async () => {
  const store = memoryStore();
  store.setItem("karing:reloaded-after-sdk-failure", "1");
  assert.equal(await loadForPage(async () => "module", { store, reload: () => assert.fail("no reload") }), "module");
  assert.equal(store.data.size, 0);
});

test("loadForPage reloads once, then gives up and allows a later manual reload to retry", async () => {
  const store = memoryStore();
  let reloads = 0;
  const failing = async () => { throw new Error("net"); };
  const first = loadForPage(failing, { store, reload: () => reloads++ });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(reloads, 1); // and `first` never settles: the page is going away
  void first;
  await assert.rejects(loadForPage(failing, { store, reload: () => reloads++ }), /net/);
  assert.equal(reloads, 1);
  assert.equal(store.data.size, 0);
});

test("loadForPage without storage never reloads", async () => {
  await assert.rejects(loadForPage(async () => { throw new Error("net"); }, { store: null, reload: () => assert.fail("no reload") }), /net/);
});
