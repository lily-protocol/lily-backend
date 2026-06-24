#!/usr/bin/env tsx
/**
 * data_generator.ts — Generate sample agent data for Lily Protocol backend.
 *
 * CLI usage:
 *   tsx tools/data_generator.ts --count 5 --seed 42 --format json
 *   tsx tools/data_generator.ts --count 5 --seed 42 --format csv
 *   tsx tools/data_generator.ts --count 5 --seed 42 --format both
 *
 * Fixed issues (bounty #38):
 *   - --format both now emits BOTH .json AND .csv files (was broken, overrode to json only)
 *   - --json and --csv flags are wired as shortcuts for --format json/csv
 *   - count validated as non-negative integer via zod
 *   - All random helpers use a seeded PRNG instance (mulberry32) for determinism
 */

import { writeFileSync } from "fs";
import { join } from "path";

import { z } from "zod";

// ---------------------------------------------------------------------------
// Seeded PRNG (Mulberry32) — replaces global Math.random() for determinism
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// CLI arg parsing (minimal, no external dependency)
// ---------------------------------------------------------------------------

interface CliArgs {
  count: number;
  seed: number;
  format: "json" | "csv" | "both";
  outputDir: string;
}

function parseArgs(argv: string[]): CliArgs {
  const raw: Record<string, string> = {};

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        raw[key] = next;
        i++;
      } else {
        raw[key] = "true";
      }
    }
  }

  // --json / --csv flags act as shortcuts for --format
  if (raw.json === "true") {
    raw.format = "json";
  }
  if (raw.csv === "true") {
    raw.format = "csv";
  }

  const schema = z.object({
    count: z.number().int().nonnegative(),
    seed: z.number().int().nonnegative().default(0),
    format: z.enum(["json", "csv", "both"]).default("json"),
    outputDir: z.string().default("."),
  });

  const parsed = schema.safeParse({
    count: raw.count ? Number(raw.count) : undefined,
    seed: raw.seed ? Number(raw.seed) : undefined,
    format: raw.format as "json" | "csv" | "both" | undefined,
    outputDir: raw.outputDir,
  });

  if (!parsed.success) {
    const messages = parsed.error.issues.map(
      (e) => `${e.path.join(".")}: ${e.message}`,
    );
    console.error("Error: invalid arguments");
    messages.forEach((m) => console.error(`  ${m}`));
    process.exit(1);
  }

  return parsed.data;
}

// ---------------------------------------------------------------------------
// Data generation helpers — all use the seeded rng instance
// ---------------------------------------------------------------------------

const CAPABILITIES_POOL = [
  "wallet-provisioning",
  "usdc-payments",
  "settlement",
  "liquidity-management",
  "payments",
  "marketplace-purchases",
  "invoice-processing",
  "treasury-monitoring",
  "compliance-checking",
  "report-generation",
];

const STATUSES = ["active", "paused"] as const;

function pickRandom<T>(rng: () => number, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function pickMultiple<T>(rng: () => number, arr: T[], n: number): T[] {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, n);
}

function generateWalletAddress(rng: () => number, name: string): string {
  const normalized = name.replace(/[^a-z0-9]/gi, "").toUpperCase();
  const padded = normalized.padEnd(55, "0").slice(0, 55);
  return `G${padded}`;
}

function generateId(rng: () => number, index: number): string {
  const hex = Math.floor(rng() * 0xffffff)
    .toString(16)
    .padStart(6, "0");
  return `agentlily_${hex}_${String(index).padStart(3, "0")}`;
}

interface AgentRow {
  id: string;
  name: string;
  description: string;
  walletAddress: string;
  status: "active" | "paused";
  capabilities: string[];
  createdAt: string;
}

function generateAgent(rng: () => number, index: number): AgentRow {
  const nameLen = 3 + Math.floor(rng() * 4);
  let name = "";
  for (let i = 0; i < nameLen; i++) {
    name += String.fromCharCode(97 + Math.floor(rng() * 26));
  }
  const nameCapitalized = name.charAt(0).toUpperCase() + name.slice(1);

  const capCount = 1 + Math.floor(rng() * 4);
  const caps = pickMultiple(rng, CAPABILITIES_POOL, capCount);
  const status = pickRandom(rng, STATUSES);
  const wallet = generateWalletAddress(rng, nameCapitalized);
  const dayOffset = Math.floor(rng() * 30);
  const createdAt = new Date(
    Date.UTC(2026, 4, 1 + dayOffset),
  ).toISOString();

  return {
    id: generateId(rng, index),
    name: `${nameCapitalized} Agent`,
    description: `Auto-generated test agent for ${caps.join(", ")}.`,
    walletAddress: wallet,
    status,
    capabilities: caps,
    createdAt,
  };
}

// ---------------------------------------------------------------------------
// Output writers
// ---------------------------------------------------------------------------

function toCsv(rows: AgentRow[]): string {
  const header = "id,name,description,walletAddress,status,capabilities,createdAt";
  const lines = [header];
  for (const row of rows) {
    lines.push(
      [
        row.id,
        row.name,
        `"${row.description.replace(/"/g, '""')}"`,
        row.walletAddress,
        row.status,
        `"${row.capabilities.join(";")}"`,
        row.createdAt,
      ].join(","),
    );
  }
  return lines.join("\n") + "\n";
}

function writeJson(rows: AgentRow[], dir: string, timestamp: string): void {
  const filename = `generated_agents_${timestamp}.json`;
  const filepath = join(dir, filename);
  writeFileSync(filepath, JSON.stringify({ agents: rows, total: rows.length }, null, 2));
  console.log(`Wrote JSON: ${filepath}`);
}

function writeCsvFile(rows: AgentRow[], dir: string, timestamp: string): void {
  const filename = `generated_agents_${timestamp}.csv`;
  const filepath = join(dir, filename);
  writeFileSync(filepath, toCsv(rows));
  console.log(`Wrote CSV: ${filepath}`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  const args = parseArgs(process.argv);
  const rng = mulberry32(args.seed);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

  const agents: AgentRow[] = [];
  for (let i = 0; i < args.count; i++) {
    agents.push(generateAgent(rng, i));
  }

  switch (args.format) {
    case "json":
      writeJson(agents, args.outputDir, timestamp);
      break;
    case "csv":
      writeCsvFile(agents, args.outputDir, timestamp);
      break;
    case "both":
      // FIXED: previously this branch only wrote JSON and ignored CSV
      writeJson(agents, args.outputDir, timestamp);
      writeCsvFile(agents, args.outputDir, timestamp);
      break;
  }

  console.log(`Generated ${agents.length} agent(s) with seed ${args.seed}`);
}

main();
