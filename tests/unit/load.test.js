import { test } from "node:test";
import assert from "node:assert/strict";
import { withRetry } from "../../public/js/load.js";

const noWait = async () => {};

test("withRetry returns the first success", async () => {
  let calls = 0;
  const value = await withRetry(async () => { calls++; if (calls < 3) throw new Error("net"); return "ok"; }, { wait: noWait });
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
