#!/usr/bin/env node
// Fails when something private is about to become public: keys, personal emails, home directories,
// or a word from a private denylist. It checks every file git would publish, plus the names, authors
// and messages of commits that are not on the remote yet. Runs in CI and before every push.
//
// The denylist is itself private, so it is never committed. Put one regular expression per line in
// .leak-denylist (ignored by git), or in the LEAK_DENYLIST environment variable.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 });

const RULES = [
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["API key", /\b(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}|xai-[A-Za-z0-9]{24,}|AIza[\w-]{30,})/],
  [
    "access token",
    /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AKIA[0-9A-Z]{16}|xox[abprs]-[\w-]{10,})/,
  ],
  [
    "home directory",
    /(?:\/home\/|\/Users\/|[A-Z]:\\Users\\)(?!user\b|you\b|name\b|runner\b)[A-Za-z0-9._-]+/,
  ],
  [
    "email address",
    /\b[\w.+-]+@(?!users\.noreply\.github\.com|anthropic\.com|example\.(?:com|org)|github\.com)[\w-]+\.(?:com|net|org|io|dev|me|co|fr|ma)\b/i,
  ],
];
const privateWords = `${process.env.LEAK_DENYLIST ?? ""}\n${
  existsSync(".leak-denylist") ? readFileSync(".leak-denylist", "utf8") : ""
}`
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"));
for (const word of privateWords) RULES.push(["denylisted word", new RegExp(word)]);

const found = [];
function scan(place, text) {
  text.split("\n").forEach((line, index) => {
    for (const [label, rule] of RULES)
      if (rule.test(line))
        found.push(`${place}:${index + 1}  ${label}: ${line.trim().slice(0, 120)}`);
  });
}

const SKIP_CONTENT = new Set(["scripts/leak-scan.mjs", "pnpm-lock.yaml"]);
const files = git("ls-files", "-co", "--exclude-standard", "-z").split("\0").filter(Boolean);
for (const file of files) {
  scan("file name", file);
  if (SKIP_CONTENT.has(file) || !existsSync(file)) continue;
  // latin1 keeps binary files searchable, so metadata inside images and fonts is checked as well.
  const bytes = readFileSync(file);
  scan(
    file,
    bytes.includes(0)
      ? bytes.toString("latin1").replace(/[^\x20-\x7e]+/g, "\n")
      : bytes.toString("utf8"),
  );
}

let commits = 0;
try {
  const log = git("log", "--format=%h%x00%an <%ae>%x00%cn <%ce>%x00%B%x01", "origin/main..HEAD");
  for (const entry of log.split("\x01").filter((item) => item.trim())) {
    commits += 1;
    const [hash, ...parts] = entry.trim().split("\0");
    for (const part of parts) scan(`commit ${hash}`, part);
  }
} catch {
  // A shallow clone has no origin/main. The files above are still checked.
}

if (found.length) {
  console.error(`Leak scan failed (${found.length}):\n${found.slice(0, 100).join("\n")}`);
  process.exit(1);
}
console.log(
  `Leak scan passed: ${files.length} files, ${commits} new commits, ${privateWords.length} private words.`,
);
