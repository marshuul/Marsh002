/**
 * Message tree helpers shared by the server and the UI.
 * A conversation is a tree: editing a message or regenerating a reply adds a sibling.
 * The "active path" is the chain from the root to the conversation's active leaf.
 */
export interface TreeNode {
  id: string;
  parentId: string | null;
  createdAt: number;
}

/** Root-to-leaf chain ending at `leafId` (empty when the leaf is unknown). */
export function activePath<T extends TreeNode>(nodes: readonly T[], leafId: string | null): T[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: T[] = [];
  const seen = new Set<string>();
  let current = leafId ? byId.get(leafId) : undefined;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain.reverse();
}

/** All nodes sharing `node`'s parent (including itself), oldest first. */
export function siblingsOf<T extends TreeNode>(nodes: readonly T[], node: T): T[] {
  return nodes
    .filter((n) => n.parentId === node.parentId)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

/** Follows the newest child repeatedly to find the leaf of a branch. */
export function deepestLeaf<T extends TreeNode>(nodes: readonly T[], fromId: string): string {
  const children = new Map<string | null, T[]>();
  for (const n of nodes) {
    const list = children.get(n.parentId) ?? [];
    list.push(n);
    children.set(n.parentId, list);
  }
  let current = fromId;
  const seen = new Set<string>();
  while (!seen.has(current)) {
    seen.add(current);
    const kids = children.get(current);
    if (!kids || kids.length === 0) break;
    const newest = kids.reduce((a, b) => (b.createdAt >= a.createdAt ? b : a));
    current = newest.id;
  }
  return current;
}
