import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function fuzzySearch(query: string, target: string): boolean {
  const q = query.toLowerCase().trim();
  const t = target.toLowerCase();

  if (!q) return true;
  if (t.includes(q)) return true;

  const qWords = q.split(/\s+/);
  const tWords = t.split(/\s+/);

  return qWords.every((qWord) => {
    return tWords.some((tWord) => {
      if (tWord.includes(qWord)) return true;

      if (Math.abs(tWord.length - qWord.length) > 2) return false;

      const tChars = tWord.split("");
      let matches = 0;
      for (const char of qWord) {
        const idx = tChars.indexOf(char);
        if (idx !== -1) {
          matches++;
          tChars.splice(idx, 1);
        }
      }

      const requiredMatches = qWord.length <= 3 ? qWord.length : qWord.length - 1;
      return matches >= requiredMatches;
    });
  });
}
