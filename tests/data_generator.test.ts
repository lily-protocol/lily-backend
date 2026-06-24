import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { execSync } from "child_process";
import { existsSync, readFileSync, rmSync, readdirSync, mkdirSync } from "fs";
import { join } from "path";

const TOOLS_DIR = join(__dirname, "..", "tools");
const TEST_OUT = join(__dirname, "..", ".logd", "test_output");

function ensureTestDir(): void {
  if (!existsSync(TEST_OUT)) {
    mkdirSync(TEST_OUT, { recursive: true });
  }
}

function cleanupTestDir(): void {
  if (existsSync(TEST_OUT)) {
    rmSync(TEST_OUT, { recursive: true, force: true });
  }
}

function runGenerator(args: string): string {
  const cmd = `npx tsx "${join(TOOLS_DIR, "data_generator.ts")}" ${args} --outputDir "${TEST_OUT}"`;
  return execSync(cmd, {
    encoding: "utf-8",
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function getJsonFiles(): string[] {
  if (!existsSync(TEST_OUT)) return [];
  return readdirSync(TEST_OUT).filter((f) => f.endsWith(".json"));
}

function getCsvFiles(): string[] {
  if (!existsSync(TEST_OUT)) return [];
  return readdirSync(TEST_OUT).filter((f) => f.endsWith(".csv"));
}

function readFirstJson(): unknown {
  const files = getJsonFiles();
  if (files.length === 0) throw new Error("No JSON files found");
  return JSON.parse(readFileSync(join(TEST_OUT, files[0]), "utf-8"));
}

function readFirstCsv(): string {
  const files = getCsvFiles();
  if (files.length === 0) throw new Error("No CSV files found");
  return readFileSync(join(TEST_OUT, files[0]), "utf-8");
}

describe("data_generator.ts", () => {
  beforeAll(() => {
    ensureTestDir();
  });

  afterAll(() => {
    cleanupTestDir();
  });

  it("--format both creates both .json and .csv files", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    const out = runGenerator("--count 3 --seed 42 --format both");
    expect(out).toContain("Wrote JSON");
    expect(out).toContain("Wrote CSV");
    expect(out).toContain("Generated 3 agent(s)");

    expect(getJsonFiles().length).toBeGreaterThan(0);
    expect(getCsvFiles().length).toBeGreaterThan(0);

    const json = readFirstJson() as { agents: unknown[] };
    expect(json.agents).toHaveLength(3);
  });

  it("--format json creates only .json", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    const out = runGenerator("--count 2 --seed 99 --format json");
    expect(out).toContain("Wrote JSON");
    expect(out).not.toContain("Wrote CSV");
    expect(getJsonFiles().length).toBeGreaterThan(0);
    expect(getCsvFiles().length).toBe(0);
  });

  it("--format csv creates only .csv", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    const out = runGenerator("--count 2 --seed 99 --format csv");
    expect(out).toContain("Wrote CSV");
    expect(out).not.toContain("Wrote JSON");
    expect(getCsvFiles().length).toBeGreaterThan(0);
  });

  it("--json flag works as shortcut for --format json", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    const out = runGenerator("--count 2 --seed 1 --json");
    expect(out).toContain("Wrote JSON");
    expect(getJsonFiles().length).toBeGreaterThan(0);
  });

  it("--csv flag works as shortcut for --format csv", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    const out = runGenerator("--count 2 --seed 1 --csv");
    expect(out).toContain("Wrote CSV");
    expect(getCsvFiles().length).toBeGreaterThan(0);
  });

  it("rejects negative count with clear error", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    expect(() => runGenerator("--count -5 --seed 1")).toThrow();
  });

  it("rejects non-integer count", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    expect(() => runGenerator("--count 3.5 --seed 1")).toThrow();
  });

  it("same seed produces identical output across runs", { timeout: 60000 }, () => {
    cleanupTestDir();
    ensureTestDir();

    runGenerator("--count 5 --seed 12345 --format json");
    const content1 = readFileSync(join(TEST_OUT, getJsonFiles()[0]), "utf-8");

    cleanupTestDir();
    ensureTestDir();

    runGenerator("--count 5 --seed 12345 --format json");
    const content2 = readFileSync(join(TEST_OUT, getJsonFiles()[0]), "utf-8");

    expect(content1).toBe(content2);
  });

  it("every generated agent has the required schema fields", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    runGenerator("--count 4 --seed 777 --format json");
    const data = readFirstJson() as { agents: Record<string, unknown>[]; total: number };

    expect(data.total).toBe(4);
    for (const agent of data.agents) {
      expect(agent).toHaveProperty("id");
      expect(agent).toHaveProperty("name");
      expect(agent).toHaveProperty("description");
      expect(agent).toHaveProperty("walletAddress");
      expect(agent).toHaveProperty("status");
      expect(agent).toHaveProperty("capabilities");
      expect(agent).toHaveProperty("createdAt");
      expect(typeof (agent.walletAddress as string)).toBe("string");
      expect((agent.walletAddress as string).startsWith("G")).toBe(true);
    }
  });

  it("csv output contains valid header and rows", { timeout: 30000 }, () => {
    cleanupTestDir();
    ensureTestDir();
    runGenerator("--count 3 --seed 55 --format csv");
    const csvContent = readFirstCsv();
    const lines = csvContent.trim().split("\n");
    expect(lines[0]).toBe("id,name,description,walletAddress,status,capabilities,createdAt");
    expect(lines.length).toBe(4);
  });
});
