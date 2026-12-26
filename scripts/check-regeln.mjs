#!/usr/bin/env node
/**
 * Poteto Lint-Katalog fuer dieses Repo.
 *
 *   npm run check:regeln
 *
 * L1 Secrets, L2 Kundendaten, L4 Gedankenstriche, L5 Platzhalter, L8 Audit.
 * Keine neuen Abhaengigkeiten. Die Sperrliste liegt ausserhalb des Repos und
 * wird nie eingecheckt.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_BLOCKLIST_PATH =
  "/workspace/chief-of-staff/kundendaten-sperrliste.txt";

const TEXT_EXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".jsonc",
  ".yml",
  ".yaml",
  ".md",
  ".txt",
  ".sql",
  ".css",
  ".html",
  ".example",
  ".py",
  ".toml",
]);

const SKIP_NAMES = new Set(["package-lock.json"]);

const PLACEHOLDERS = ["[OFFEN]", "[UNSICHER]", "[ENTSCHEIDUNG]"];

const EXAMPLE_EMAIL_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "example.edu",
  "example.de",
  "beispiel.de",
  "beispiel.com",
  "beispiel.org",
  "localhost",
  "invalid",
  "test",
]);

const LEGAL_PATH =
  /(^|\/)(impressum|imprint|legal|datenschutz|privacy|agb|terms)(\.|\/|$)/i;

const TEST_PATH = /(^|\/)(__tests__|tests)(\/|$)|(\.|-)(test|spec)\.[^.]+$/i;

const SECRET_ALLOW =
  /(fake|example|beispiel|dummy|placeholder|changeme|redacted|your[-_]|dein|todo|xxx+|nur-test|kein-geheimnis|^\.\.\.$|^<.*>$|^\$\{?[A-Z0-9_]+\}?$|^process\.env\b)/i;

/** Maskiert einen Fund, damit Schluessel nicht im Log stehen. */
export function maskSecret(value) {
  const text = String(value ?? "");
  if (text.length <= 6) return "*".repeat(Math.max(text.length, 4));
  return `${text.slice(0, 3)}...${text.slice(-2)}`;
}

function isTextFile(file) {
  const base = file.split("/").pop() ?? file;
  if (SKIP_NAMES.has(base)) return false;
  if (base.startsWith(".env")) return true;
  if (base.endsWith(".example")) return true;
  return TEXT_EXT.has(extname(base).toLowerCase());
}

function walkFiles(root, dir = root, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === ".next" || name === ".open-next" || name === ".wrangler") {
      continue;
    }
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(root, full, out);
    else out.push(relative(root, full).split("\\").join("/"));
  }
  return out;
}

/** Listet versionierte Dateien, sonst den Baum ohne Build-Ordner. */
export function listRepoFiles(root) {
  const git = spawnSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "buffer",
  });
  if (git.status === 0 && git.stdout) {
    return git.stdout
      .toString("utf8")
      .split("\0")
      .filter(Boolean);
  }
  return walkFiles(root);
}

export function readRepoFiles(root, files = listRepoFiles(root)) {
  const out = [];
  for (const file of files) {
    if (!isTextFile(file)) continue;
    const full = join(root, file);
    if (!existsSync(full) || !statSync(full).isFile()) continue;
    out.push({ path: file, content: readFileSync(full, "utf8") });
  }
  return out;
}

function eachLine(content, fn) {
  const lines = content.split(/\n/);
  for (let i = 0; i < lines.length; i++) fn(lines[i], i + 1);
}

function isAllowedSecretValue(value) {
  const v = String(value ?? "").trim().replace(/^['"]|['"]$/g, "");
  if (!v) return true;
  if (v.length < 8) return true;
  if (SECRET_ALLOW.test(v)) return true;
  if (/^(true|false|null|undefined)$/i.test(v)) return true;
  // Codeausdruecke wie conn[2] oder process.env.X sind keine eingetragenen Werte.
  if (/[\[\]();]/.test(v)) return true;
  if (/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)+$/.test(v)) return true;
  if (/\\n/.test(v)) return true;
  // Lesbare Testphrasen wie sechzehn-zeichen sind keine Schluessel.
  if (/^[a-z]+(?:-[a-z]+)+$/.test(v)) return true;
  return false;
}

const SECRET_PATTERNS = [
  {
    kind: "private-key",
    re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  },
  {
    kind: "google-api-key",
    re: /\b(AIza[0-9A-Za-z_-]{20,})\b/g,
  },
  {
    kind: "anthropic-key",
    re: /\b(sk-ant-[0-9A-Za-z_-]{16,})\b/g,
  },
  {
    kind: "openai-key",
    re: /\b(sk-(?!ant-)[0-9A-Za-z]{20,})\b/g,
  },
  {
    kind: "github-token",
    re: /\b((?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,})\b/g,
  },
  {
    kind: "slack-token",
    re: /\b(xox[baprs]-[0-9A-Za-z-]{10,})\b/g,
  },
  {
    kind: "aws-access-key",
    re: /\b(AKIA[0-9A-Z]{16})\b/g,
  },
  {
    kind: "npm-token",
    re: /\b(npm_[0-9A-Za-z]{20,})\b/g,
  },
];

const ASSIGN_RE =
  /\b([A-Z][A-Z0-9_]*(?:API_KEY|SECRET|PASSWORD|PASSWD|TOKEN|ACCESS_CODE|ACCESS_KEY)|(?:apiKey|api_key|secret|password|passwd|token|accessCode|access_code))\b\s*[:=]\s*(?:(['"])([^'"]*)\2|([^\s'",}{#\\]+))/g;

const CONN_RE =
  /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/([^:/?\s]+):([^@/\s]+)@([^:/?\s]+)/gi;

/** L1: fest eingetragene Schluessel, Tokens, Passwoerter. */
export function scanSecrets(files) {
  const findings = [];
  for (const file of files) {
    eachLine(file.content, (line, lineNo) => {
      for (const pattern of SECRET_PATTERNS) {
        if (pattern.kind === "private-key") {
          if (pattern.re.test(line) && !/BEISPIEL|EXAMPLE|FAKE|REDIGIERT/i.test(line)) {
            findings.push({
              rule: "L1",
              path: file.path,
              line: lineNo,
              kind: pattern.kind,
              masked: maskSecret("PRIVATE KEY"),
            });
          }
          continue;
        }
        pattern.re.lastIndex = 0;
        let match;
        while ((match = pattern.re.exec(line))) {
          const value = match[1];
          if (isAllowedSecretValue(value)) continue;
          findings.push({
            rule: "L1",
            path: file.path,
            line: lineNo,
            kind: pattern.kind,
            masked: maskSecret(value),
          });
        }
      }

      ASSIGN_RE.lastIndex = 0;
      let assigned;
      while ((assigned = ASSIGN_RE.exec(line))) {
        const value = assigned[3] ?? assigned[4] ?? "";
        if (isAllowedSecretValue(value)) continue;
        if (/^(true|false)$/i.test(value)) continue;
        if (/^[A-Za-zÄÖÜäöüß]+$/.test(value) && value.length < 16) continue;
        findings.push({
          rule: "L1",
          path: file.path,
          line: lineNo,
          kind: "assignment",
          masked: maskSecret(value),
        });
      }

      CONN_RE.lastIndex = 0;
      let conn;
      while ((conn = CONN_RE.exec(line))) {
        const password = conn[2];
        const host = conn[3];
        if (isAllowedSecretValue(password)) continue;
        if (EXAMPLE_EMAIL_DOMAINS.has(host) || host.endsWith(".example.com") || host === "localhost" || host === "127.0.0.1" || host.endsWith(".example.de")) {
          continue;
        }
        findings.push({
          rule: "L1",
          path: file.path,
          line: lineNo,
          kind: "connection-string",
          masked: maskSecret(password),
        });
      }
    });
  }
  return findings;
}

export function isExampleEmail(email) {
  const value = String(email).trim().toLowerCase();
  const at = value.lastIndexOf("@");
  if (at < 1) return false;
  const domain = value.slice(at + 1);
  if (EXAMPLE_EMAIL_DOMAINS.has(domain)) return true;
  if (domain.endsWith(".example.com") || domain.endsWith(".example.de") || domain.endsWith(".beispiel.de")) {
    return true;
  }
  return false;
}

export function isExamplePhone(phone) {
  const digits = String(phone).replace(/\D/g, "");
  if (digits.length < 6) return true;
  if (/^0+$/.test(digits)) return true;
  if (/0{5,}/.test(digits)) return true;
  if (/1234567|12345678|01234567/.test(digits)) return true;
  if (/55501\d{2}|555\d{4}/.test(digits)) return true;
  return false;
}

function isLegalPath(path) {
  return LEGAL_PATH.test(path);
}

function isCodeOrFixture(path) {
  return (
    path.startsWith("src/") ||
    path.startsWith("app/") ||
    path.startsWith("tests/") ||
    path.startsWith("scripts/") ||
    path.startsWith("knowledge/") ||
    path.startsWith("fixtures/")
  );
}

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_RE =
  /(?<![A-Za-z0-9])(?:\+\d{1,3}|00\d{1,3}|0\d{1,5})(?:[\s/().-]*\d){6,14}(?![A-Za-z0-9])/g;
const DATE_RE = /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/;

export function loadBlocklist(path) {
  if (!path || !existsSync(path)) return { path, present: false, entries: [] };
  const entries = readFileSync(path, "utf8")
    .split(/\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  return { path, present: true, entries };
}

/** L2: Sperrliste plus fremde E-Mails und Telefonnummern in Code und Fixtures. */
export function scanKundendaten(files, blocklist = { present: false, entries: [] }) {
  const findings = [];
  for (const file of files) {
    eachLine(file.content, (line, lineNo) => {
      if (blocklist.present) {
        const hay = line.toLowerCase();
        for (const entry of blocklist.entries) {
          if (hay.includes(entry.toLowerCase())) {
            findings.push({
              rule: "L2",
              path: file.path,
              line: lineNo,
              kind: "blocklist",
              masked: maskSecret(entry),
            });
          }
        }
      }

      if (!isCodeOrFixture(file.path) || isLegalPath(file.path)) return;

      EMAIL_RE.lastIndex = 0;
      let email;
      while ((email = EMAIL_RE.exec(line))) {
        if (isExampleEmail(email[0])) continue;
        findings.push({
          rule: "L2",
          path: file.path,
          line: lineNo,
          kind: "email",
          masked: maskSecret(email[0]),
        });
      }

      PHONE_RE.lastIndex = 0;
      let phone;
      while ((phone = PHONE_RE.exec(line))) {
        const raw = phone[0];
        if (DATE_RE.test(raw.trim())) continue;
        const digits = raw.replace(/\D/g, "");
        if (digits.length < 10 || digits.length > 15) continue;
        const before = line.slice(0, phone.index);
        if (/https?:\/\/\S*$/i.test(before) || /\/\S*$/.test(before)) continue;
        if (isExamplePhone(raw)) continue;
        findings.push({
          rule: "L2",
          path: file.path,
          line: lineNo,
          kind: "phone",
          masked: maskSecret(raw),
        });
      }
    });
  }
  return findings;
}

function isDashScope(path) {
  if (path.endsWith(".md")) return true;
  if (TEST_PATH.test(path)) return false;
  return (
    (path.startsWith("src/") || path.startsWith("app/")) &&
    /\.(ts|tsx|js|mjs|css|html)$/.test(path)
  );
}

/** L4: Halbgeviert- und Geviertstrich in UI-Quellen und Markdown. */
export function scanDashes(files) {
  const findings = [];
  for (const file of files) {
    if (!isDashScope(file.path)) continue;
    eachLine(file.content, (line, lineNo) => {
      if (line.includes("\u2013") || line.includes("\u2014")) {
        const kind = line.includes("\u2014") ? "em-dash" : "en-dash";
        findings.push({
          rule: "L4",
          path: file.path,
          line: lineNo,
          kind,
          masked: kind,
        });
      }
    });
  }
  return findings;
}

function isDocPath(path) {
  return path.startsWith("docs/") && path.endsWith(".md");
}

function isShippedSource(path) {
  if (TEST_PATH.test(path)) return false;
  return (
    (path.startsWith("src/") || path.startsWith("app/")) &&
    /\.(ts|tsx|js|mjs)$/.test(path)
  );
}

/** L5: Platzhalter in Doku zaehlen, in UI-Quellen verbieten. */
export function scanPlaceholders(files) {
  const counts = { "[OFFEN]": 0, "[UNSICHER]": 0, "[ENTSCHEIDUNG]": 0 };
  const findings = [];
  for (const file of files) {
    eachLine(file.content, (line, lineNo) => {
      for (const marker of PLACEHOLDERS) {
        if (!line.includes(marker)) continue;
        const n = line.split(marker).length - 1;
        if (isDocPath(file.path)) counts[marker] += n;
        if (isShippedSource(file.path)) {
          findings.push({
            rule: "L5",
            path: file.path,
            line: lineNo,
            kind: marker,
            masked: marker,
          });
        }
      }
    });
  }
  return { counts, findings };
}

function looksOffline(text) {
  return /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|network|offline|getaddrinfo|audit endpoint|503|502|certificate/i.test(
    text,
  );
}

function runNpm(args, cwd) {
  return spawnSync("npm", args, {
    cwd,
    encoding: "utf8",
    timeout: 120000,
    env: { ...process.env, npm_config_fund: "false" },
  });
}

function summarizeAudit(stdout) {
  try {
    const json = JSON.parse(stdout);
    const v = json.metadata?.vulnerabilities ?? {};
    return `info ${v.info ?? 0}, low ${v.low ?? 0}, moderate ${v.moderate ?? 0}, high ${v.high ?? 0}, critical ${v.critical ?? 0}`;
  } catch {
    const line = stdout
      .split("\n")
      .map((s) => s.trim())
      .find((s) => /vulnerabilit/i.test(s) || /found \d+/i.test(s));
    return line || "keine auswertbare Zusammenfassung";
  }
}

/**
 * L8: Produktionsaudit auf high/critical ist blockierend.
 * Das volle Audit ist nur ein Bericht. Ohne Netz wird sauber uebersprungen.
 */
export function scanAudit(root, runner = runNpm) {
  const report = {
    blocking: [],
    notes: [],
    offline: false,
    prodSummary: "",
    fullSummary: "",
    fullOutput: "",
  };

  const prod = runner(["audit", "--omit=dev", "--audit-level=high", "--json"], root);
  const prodText = `${prod.stdout ?? ""}\n${prod.stderr ?? ""}\n${prod.error?.message ?? ""}`;
  if (prod.error || looksOffline(prodText) || prod.status === null) {
    report.offline = true;
    report.notes.push("L8: npm audit nicht erreichbar, Produktionspruefung uebersprungen.");
  } else {
    report.prodSummary = summarizeAudit(prod.stdout || "{}");
    if (prod.status && prod.status !== 0) {
      report.blocking.push({
        rule: "L8",
        path: "package-lock.json",
        line: 0,
        kind: "prod-audit",
        masked: report.prodSummary,
      });
    }
  }

  const full = runner(["audit"], root);
  const fullText = `${full.stdout ?? ""}\n${full.stderr ?? ""}\n${full.error?.message ?? ""}`;
  if (full.error || looksOffline(fullText) || full.status === null) {
    report.offline = true;
    report.notes.push("L8: volles npm audit nicht erreichbar, Bericht uebersprungen.");
  } else {
    report.fullOutput = (full.stdout || full.stderr || "").trim();
    report.fullSummary = summarizeAudit(
      runner(["audit", "--json"], root).stdout || "{}",
    );
  }
  return report;
}

function formatFinding(f) {
  const where = f.line ? `${f.path}:${f.line}` : f.path;
  return `${f.rule} ${where} ${f.kind} ${f.masked}`.trim();
}

export function runChecks(options = {}) {
  const root = resolve(options.root ?? process.cwd());
  const env = options.env ?? process.env;
  const blocklistPath = env.MWD_BLOCKLIST_PATH || DEFAULT_BLOCKLIST_PATH;
  const blocklist = options.blocklist ?? loadBlocklist(blocklistPath);
  const blocklistAbs = blocklist.path ? resolve(blocklist.path) : "";
  const files = (options.files ?? readRepoFiles(root)).filter((file) => {
    if (!blocklistAbs) return true;
    return resolve(root, file.path) !== blocklistAbs;
  });
  const skipAudit = Boolean(options.skipAudit);

  const l1 = scanSecrets(files);
  const l2 = scanKundendaten(files, blocklist);
  const l4 = scanDashes(files);
  const l5 = scanPlaceholders(files);
  const l8 = skipAudit ? { blocking: [], notes: ["L8: uebersprungen."], offline: false, prodSummary: "", fullSummary: "", fullOutput: "" } : scanAudit(root, options.auditRunner);

  const findings = [...l1, ...l2, ...l4, ...l5.findings, ...l8.blocking];
  return {
    ok: findings.length === 0,
    findings,
    placeholders: l5.counts,
    blocklist,
    audit: l8,
  };
}

function printResult(result) {
  console.log("Poteto Lint-Katalog");
  console.log(
    `L2 Sperrliste: ${result.blocklist.present ? `gelesen (${result.blocklist.entries.length} Eintraege)` : "nicht vorhanden, uebersprungen"}`,
  );
  console.log(
    `L5 Doku: [OFFEN] ${result.placeholders["[OFFEN]"]}, [UNSICHER] ${result.placeholders["[UNSICHER]"]}, [ENTSCHEIDUNG] ${result.placeholders["[ENTSCHEIDUNG]"]}`,
  );
  if (result.audit.prodSummary) console.log(`L8 Produktion: ${result.audit.prodSummary}`);
  if (result.audit.fullSummary) console.log(`L8 gesamt: ${result.audit.fullSummary}`);
  if (result.audit.fullOutput) {
    console.log("L8 voller npm audit Bericht:");
    console.log(result.audit.fullOutput);
  }
  for (const note of result.audit.notes) console.log(note);

  if (result.findings.length === 0) {
    console.log("Keine blockierenden Funde.");
    return;
  }
  console.error(`${result.findings.length} blockierende Funde:`);
  for (const finding of result.findings) console.error(formatFinding(finding));
}

function parseArgs(argv) {
  const out = { root: process.cwd(), skipAudit: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--root") out.root = argv[++i];
    else if (argv[i] === "--skip-audit") out.skipAudit = true;
  }
  return out;
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return pathToFileURL(resolve(entry)).href === import.meta.url;
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  const args = parseArgs(process.argv.slice(2));
  const result = runChecks(args);
  printResult(result);
  process.exit(result.ok ? 0 : 1);
}
