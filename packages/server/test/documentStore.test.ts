import { afterEach, beforeEach, expect, it } from "vitest";
import { arrayUnion, DocumentStore } from "../src/documentStore.js";

let store: DocumentStore;
beforeEach(() => {
  store = new DocumentStore(":memory:");
});
afterEach(() => store.close());

it("stores, merges, lists and deletes documents", async () => {
  const ref = store.doc("users/local/notes/a");
  await ref.set({ text: "one", tags: ["x"] });
  await ref.set({ pinned: true }, { merge: true });
  expect((await ref.get()).data()).toEqual({ text: "one", tags: ["x"], pinned: true });
  await store.doc("users/local/notes/b").set({ text: "two" });
  await store.doc("users/local/other/c").set({ text: "elsewhere" });
  expect((await store.list("users/local/notes")).map((item) => item.id)).toEqual(["a", "b"]);
  await ref.delete();
  expect((await ref.get()).exists).toBe(false);
});

it("never loses an update when transactions overlap", async () => {
  const ref = store.doc("counters/one");
  await ref.set({ value: 0 });
  await Promise.all(
    Array.from({ length: 25 }, () =>
      store.runTransaction(async (transaction) => {
        const value = (await transaction.get(ref)).get("value") as number;
        await new Promise((resolve) => setTimeout(resolve, 1));
        transaction.update(ref, { value: value + 1 });
      }),
    ),
  );
  expect((await ref.get()).get("value")).toBe(25);
});

it("writes nothing when a transaction fails, and keeps working afterwards", async () => {
  const ref = store.doc("counters/one");
  await ref.set({ value: 1, log: ["a"] });
  await expect(
    store.runTransaction(async (transaction) => {
      transaction.update(ref, { value: 2 });
      transaction.create(ref, { value: 3 });
    }),
  ).rejects.toThrow(/already exists/);
  expect((await ref.get()).get("value")).toBe(1);
  await store.runTransaction(async (transaction) => {
    transaction.update(ref, { log: arrayUnion("a", "b") });
  });
  expect((await ref.get()).get("log")).toEqual(["a", "b"]);
});

it("rejects malformed paths and field names", async () => {
  expect(() => store.doc("users/local/notes")).toThrow(/Invalid document path/);
  await expect(store.findWhereIn("a", "x') OR 1=1 --", ["y"], 1)).rejects.toThrow(/Invalid field/);
});
