import { describe, expect, it } from "vitest";
import { activePath, deepestLeaf, siblingsOf } from "../src";

const n = (id: string, parentId: string | null, createdAt: number) => ({ id, parentId, createdAt });
// u1 -> a1 -> u2 -> a2
//         \-> u2b -> a2b   (edit of u2)
//  \-> a1b                  (regenerate of a1)
const nodes = [
  n("u1", null, 1),
  n("a1", "u1", 2),
  n("u2", "a1", 3),
  n("a2", "u2", 4),
  n("u2b", "a1", 5),
  n("a2b", "u2b", 6),
  n("a1b", "u1", 7),
];

describe("tree", () => {
  it("builds the active path from a leaf", () => {
    expect(activePath(nodes, "a2").map((x) => x.id)).toEqual(["u1", "a1", "u2", "a2"]);
    expect(activePath(nodes, "missing")).toEqual([]);
    expect(activePath(nodes, null)).toEqual([]);
  });

  it("lists siblings oldest first", () => {
    const u2 = nodes[2];
    if (!u2) throw new Error("fixture");
    expect(siblingsOf(nodes, u2).map((x) => x.id)).toEqual(["u2", "u2b"]);
  });

  it("follows the newest child to the branch leaf", () => {
    expect(deepestLeaf(nodes, "a1")).toBe("a2b");
    expect(deepestLeaf(nodes, "u2")).toBe("a2");
    expect(deepestLeaf(nodes, "a1b")).toBe("a1b");
  });

  it("survives cycles", () => {
    const loop = [n("x", "y", 1), n("y", "x", 2)];
    expect(activePath(loop, "x").length).toBeLessThanOrEqual(2);
  });
});
