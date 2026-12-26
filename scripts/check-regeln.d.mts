export type Finding = {
  rule: string;
  path: string;
  line: number;
  kind: string;
  masked: string;
};

export type RepoFile = {
  path: string;
  content: string;
};

export type Blocklist = {
  path?: string;
  present: boolean;
  entries: string[];
};

export type PlaceholderCounts = {
  "[OFFEN]": number;
  "[UNSICHER]": number;
  "[ENTSCHEIDUNG]": number;
};

export type AuditReport = {
  blocking: Finding[];
  notes: string[];
  offline: boolean;
  prodSummary: string;
  fullSummary: string;
  fullOutput: string;
};

export type CheckResult = {
  ok: boolean;
  findings: Finding[];
  placeholders: PlaceholderCounts;
  blocklist: Blocklist;
  audit: AuditReport;
};

export declare const DEFAULT_BLOCKLIST_PATH: string;

export declare function maskSecret(value: string): string;
export declare function listRepoFiles(root: string): string[];
export declare function readRepoFiles(root: string, files?: string[]): RepoFile[];
export declare function scanSecrets(files: RepoFile[]): Finding[];
export declare function isExampleEmail(email: string): boolean;
export declare function isExamplePhone(phone: string): boolean;
export declare function loadBlocklist(path: string): Blocklist;
export declare function scanKundendaten(files: RepoFile[], blocklist?: Blocklist): Finding[];
export declare function scanDashes(files: RepoFile[]): Finding[];
export declare function scanPlaceholders(files: RepoFile[]): {
  counts: PlaceholderCounts;
  findings: Finding[];
};
export declare function scanAudit(
  root: string,
  runner?: (
    args: string[],
    cwd: string,
  ) => {
    status: number | null;
    stdout?: string;
    stderr?: string;
    error?: { message?: string };
  },
): AuditReport;
export declare function runChecks(options?: {
  root?: string;
  env?: Record<string, string | undefined>;
  files?: RepoFile[];
  blocklist?: Blocklist;
  skipAudit?: boolean;
  auditRunner?: (
    args: string[],
    cwd: string,
  ) => {
    status: number | null;
    stdout?: string;
    stderr?: string;
    error?: { message?: string };
  };
}): CheckResult;
