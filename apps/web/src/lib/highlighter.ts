import type { BundledLanguage } from "shiki/bundle/web";
import { bundledLanguages, bundledLanguagesAlias, codeToHtml } from "shiki/bundle/web";

const THEMES = {
  light: "github-light-default",
  dark: "github-dark-default",
} as const;

const LANG_LABELS: Record<string, string> = {
  javascript: "JavaScript",
  js: "JavaScript",
  jsx: "JSX",
  typescript: "TypeScript",
  ts: "TypeScript",
  tsx: "TSX",
  python: "Python",
  py: "Python",
  java: "Java",
  c: "C",
  cpp: "C++",
  "c++": "C++",
  csharp: "C#",
  cs: "C#",
  php: "PHP",
  ruby: "Ruby",
  rb: "Ruby",
  go: "Go",
  golang: "Go",
  rust: "Rust",
  rs: "Rust",
  swift: "Swift",
  kotlin: "Kotlin",
  sql: "SQL",
  html: "HTML",
  css: "CSS",
  scss: "SCSS",
  sass: "Sass",
  json: "JSON",
  json5: "JSON5",
  jsonc: "JSONC",
  yaml: "YAML",
  yml: "YAML",
  markdown: "Markdown",
  md: "Markdown",
  bash: "Bash",
  sh: "Shell",
  shell: "Shell",
  shellscript: "Shell",
  zsh: "Zsh",
  xml: "XML",
  r: "R",
  julia: "Julia",
  jl: "Julia",
  graphql: "GraphQL",
  gql: "GraphQL",
  dart: "Dart",
  lua: "Lua",
  perl: "Perl",
  haskell: "Haskell",
  scala: "Scala",
  matlab: "MATLAB",
  vue: "Vue",
  svelte: "Svelte",
  mermaid: "Mermaid",
};

export function getLangDisplayName(lang: string | undefined): string | null {
  if (!lang) return null;
  const key = lang.toLowerCase();
  return LANG_LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

const LANG_EXTENSIONS: Record<string, string> = {
  javascript: "js",
  js: "js",
  jsx: "jsx",
  typescript: "ts",
  ts: "ts",
  tsx: "tsx",
  python: "py",
  py: "py",
  java: "java",
  c: "c",
  cpp: "cpp",
  "c++": "cpp",
  csharp: "cs",
  cs: "cs",
  php: "php",
  ruby: "rb",
  rb: "rb",
  go: "go",
  golang: "go",
  rust: "rs",
  rs: "rs",
  swift: "swift",
  kotlin: "kt",
  sql: "sql",
  html: "html",
  css: "css",
  scss: "scss",
  sass: "sass",
  json: "json",
  json5: "json5",
  jsonc: "jsonc",
  yaml: "yaml",
  yml: "yaml",
  markdown: "md",
  md: "md",
  bash: "sh",
  sh: "sh",
  shell: "sh",
  shellscript: "sh",
  zsh: "zsh",
  xml: "xml",
  r: "r",
  julia: "jl",
  jl: "jl",
  graphql: "graphql",
  gql: "graphql",
  dart: "dart",
  lua: "lua",
  perl: "pl",
  haskell: "hs",
  scala: "scala",
  matlab: "m",
  vue: "vue",
  svelte: "svelte",
  mermaid: "mmd",

  cplusplus: "cpp",
  "c#": "cs",
  objectivec: "m",
  "objective-c": "m",
  objc: "m",
  objectivecpp: "mm",
  fsharp: "fs",
  "f#": "fs",
  vb: "vb",
  vbnet: "vb",
  visualbasic: "vb",
  coffeescript: "coffee",
  coffee: "coffee",
  elixir: "ex",
  ex: "ex",
  erlang: "erl",
  erl: "erl",
  clojure: "clj",
  clj: "clj",
  groovy: "groovy",
  powershell: "ps1",
  ps1: "ps1",
  ps: "ps1",
  pwsh: "ps1",
  batch: "bat",
  bat: "bat",
  cmd: "bat",
  ini: "ini",
  conf: "conf",
  config: "conf",
  properties: "properties",
  toml: "toml",
  diff: "diff",
  patch: "patch",
  nginx: "conf",
  vim: "vim",
  viml: "vim",
  tex: "tex",
  latex: "tex",
  protobuf: "proto",
  proto: "proto",
  solidity: "sol",
  sol: "sol",
  assembly: "asm",
  asm: "asm",
  nasm: "asm",
  verilog: "v",
  vhdl: "vhd",
  prolog: "pl",
  scheme: "scm",
  lisp: "lisp",
  elm: "elm",
  ocaml: "ml",
  ml: "ml",
  nim: "nim",
  zig: "zig",
  crystal: "cr",
  fortran: "f90",
  f90: "f90",
  cobol: "cbl",
  pascal: "pas",
  delphi: "pas",
  python3: "py",
  python2: "py",
  node: "js",
  nodejs: "js",
  plaintext: "txt",
  plain: "txt",
  text: "txt",
  none: "txt",
  pseudocode: "txt",
  pseudo: "txt",
  algorithm: "txt",
  algorithme: "txt",
};

/** Fence tags that are conventionally saved under one fixed filename rather
 * than a generic "code.<ext>" (e.g. a Dockerfile has no extension at all). */
const SPECIAL_FILENAMES: Record<string, string> = {
  dockerfile: "Dockerfile",
  docker: "Dockerfile",
  makefile: "Makefile",
  make: "Makefile",
};

/** Falls back to the raw lang token (if it's a safe bare word) or "txt". */
export function getLangExtension(lang: string | undefined): string {
  if (!lang) return "txt";
  const key = lang.toLowerCase();
  if (LANG_EXTENSIONS[key]) return LANG_EXTENSIONS[key];
  return /^[a-z0-9]+$/.test(key) ? key : "txt";
}

/** The filename a CodeBlock's Download button should save under, given its
 * fence language tag (undefined for an untagged block). */
export function getDownloadFilename(lang: string | undefined): string {
  const key = lang?.toLowerCase();
  if (key && SPECIAL_FILENAMES[key]) return SPECIAL_FILENAMES[key];
  return `code.${getLangExtension(lang)}`;
}

function resolveLang(lang: string | undefined): BundledLanguage | "text" {
  if (!lang) return "text";
  const key = lang.toLowerCase();
  if (key in bundledLanguages || key in bundledLanguagesAlias) {
    return key as BundledLanguage;
  }
  return "text";
}

export async function highlightCode(code: string, lang: string | undefined): Promise<string> {
  const resolvedLang = resolveLang(lang);
  try {
    return await codeToHtml(code, {
      lang: resolvedLang,
      themes: THEMES,
      defaultColor: false,
    });
  } catch (err) {
    console.warn("[highlighter] Shiki failed, falling back to plain text:", err);
    return codeToHtml(code, {
      lang: "text",
      themes: THEMES,
      defaultColor: false,
    });
  }
}
