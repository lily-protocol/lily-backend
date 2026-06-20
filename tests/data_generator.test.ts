import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { DataGenerator, SeededRandom } from "../tools/data_generator";

describe("SeededRandom & Determinism", () => {
  it("generates deterministic random values for a given seed", () => {
    const rng1 = new SeededRandom(12345);
    const rng2 = new SeededRandom(12345);

    for (let i = 0; i < 50; i++) {
      expect(rng1.random()).toBe(rng2.random());
      expect(rng1.randint(1, 100)).toBe(rng2.randint(1, 100));
      expect(rng1.uniform(0.5, 9.5)).toBe(rng2.uniform(0.5, 9.5));
      expect(rng1.gauss(10, 2)).toBe(rng2.gauss(10, 2));
      expect(rng1.expovariate(1.5)).toBe(rng2.expovariate(1.5));
      const arr = ["a", "b", "c", "d"];
      expect(rng1.choice(arr)).toBe(rng2.choice(arr));
    }
  });

  it("generates different sequences for different seeds", () => {
    const rng1 = new SeededRandom(111);
    const rng2 = new SeededRandom(222);

    let differs = false;
    for (let i = 0; i < 10; i++) {
      if (rng1.random() !== rng2.random()) {
        differs = true;
        break;
      }
    }
    expect(differs).toBe(true);
  });
});

describe("DataGenerator Schema Basics & Determinism", () => {
  it("generates deterministic data arrays with the same seed", () => {
    const gen1 = new DataGenerator(42);
    const gen2 = new DataGenerator(42);

    const users1 = gen1.generateUsers(10);
    const users2 = gen2.generateUsers(10);
    expect(users1).toEqual(users2);

    const orders1 = gen1.generateOrders(20);
    const orders2 = gen2.generateOrders(20);
    expect(orders1).toEqual(orders2);

    const trades1 = gen1.generateTrades(30);
    const trades2 = gen2.generateTrades(30);
    expect(trades1).toEqual(trades2);

    const ticks1 = gen1.generateTicks("BTC/USD", 50);
    const ticks2 = gen2.generateTicks("BTC/USD", 50);
    expect(ticks1).toEqual(ticks2);

    const candles1 = gen1.generateCandles("ETH/USD", 5, 20);
    const candles2 = gen2.generateCandles("ETH/USD", 5, 20);
    expect(candles1).toEqual(candles2);
  });

  it("correctly implements schema basics", () => {
    const gen = new DataGenerator(999);
    const users = gen.generateUsers(5);

    expect(users.length).toBe(5);
    expect(users[0]).toHaveProperty("id");
    expect(users[0]).toHaveProperty("email");
    expect(users[0]).toHaveProperty("name");
    expect(users[0]).toHaveProperty("phone");
    expect(users[0]!.preferences).toHaveProperty("theme");

    const orders = gen.generateOrders(5);
    expect(orders.length).toBe(5);
    expect(orders[0]).toHaveProperty("id");
    expect(orders[0]).toHaveProperty("user_id");
    expect(orders[0]).toHaveProperty("instrument");
    expect(orders[0]).toHaveProperty("side");
    expect(orders[0]).toHaveProperty("quantity");

    const trades = gen.generateTrades(5);
    expect(trades.length).toBe(5);
    expect(trades[0]).toHaveProperty("id");
    expect(trades[0]).toHaveProperty("total");
    expect(trades[0]).toHaveProperty("buyer");
    expect(trades[0]).toHaveProperty("seller");
  });
});

describe("DataGenerator CLI Integration", () => {
  const outputDir = path.join(__dirname, "../tmp_test_data");

  const cleanup = () => {
    if (fs.existsSync(outputDir)) {
      try {
        fs.rmSync(outputDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  };

  describe("Count validation", () => {
    it("fails with clear error when count arguments are negative", () => {
      // Test negative users
      try {
        execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --users=-10`, { stdio: "pipe" });
        throw new Error("CLI should have exited with failure");
      } catch (err: unknown) {
        expect((err as { stderr: Buffer }).stderr.toString()).toContain("Error: --users count cannot be negative");
      }

      // Test negative orders
      try {
        execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --orders=-5`, { stdio: "pipe" });
        throw new Error("CLI should have exited with failure");
      } catch (err: unknown) {
        expect((err as { stderr: Buffer }).stderr.toString()).toContain("Error: --orders count cannot be negative");
      }

      // Test negative trades
      try {
        execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --trades=-1`, { stdio: "pipe" });
        throw new Error("CLI should have exited with failure");
      } catch (err: unknown) {
        expect((err as { stderr: Buffer }).stderr.toString()).toContain("Error: --trades count cannot be negative");
      }

      // Test negative ticks
      try {
        execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --ticks=-100`, { stdio: "pipe" });
        throw new Error("CLI should have exited with failure");
      } catch (err: unknown) {
        expect((err as { stderr: Buffer }).stderr.toString()).toContain("Error: --ticks count cannot be negative");
      }

      // Test negative candles
      try {
        execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --candles=-30`, { stdio: "pipe" });
        throw new Error("CLI should have exited with failure");
      } catch (err: unknown) {
        expect((err as { stderr: Buffer }).stderr.toString()).toContain("Error: --candles count cannot be negative");
      }
    }, 60000);
  });

  describe("Format and Flag handling", () => {
    it("creates only JSON files when --format json is supplied", () => {
      cleanup();
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --format json --users 2 --orders 2 --trades 2 --ticks 2 --candles 2`);

      expect(fs.existsSync(path.join(outputDir, "users.json"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "users.csv"))).toBe(false);
      cleanup();
    }, 20000);

    it("creates only CSV files when --format csv is supplied", () => {
      cleanup();
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --format csv --users 2 --orders 2 --trades 2 --ticks 2 --candles 2`);

      expect(fs.existsSync(path.join(outputDir, "users.csv"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "users.json"))).toBe(false);
      cleanup();
    }, 20000);

    it("creates both JSON and CSV files when --format both is supplied", () => {
      cleanup();
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --format both --users 2 --orders 2 --trades 2 --ticks 2 --candles 2`);

      expect(fs.existsSync(path.join(outputDir, "users.json"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "users.csv"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "orders.json"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "orders.csv"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "trades.json"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "trades.csv"))).toBe(true);
      cleanup();
    }, 20000);

    it("creates both JSON and CSV files when both --json and --csv flags are set", () => {
      cleanup();
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --json --csv --users 2 --orders 2 --trades 2 --ticks 2 --candles 2`);

      expect(fs.existsSync(path.join(outputDir, "users.json"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "users.csv"))).toBe(true);
      cleanup();
    }, 20000);

    it("creates only JSON when only --json flag is set", () => {
      cleanup();
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --json --users 2 --orders 2 --trades 2 --ticks 2 --candles 2`);

      expect(fs.existsSync(path.join(outputDir, "users.json"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "users.csv"))).toBe(false);
      cleanup();
    }, 20000);

    it("creates only CSV when only --csv flag is set", () => {
      cleanup();
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${outputDir}" --csv --users 2 --orders 2 --trades 2 --ticks 2 --candles 2`);

      expect(fs.existsSync(path.join(outputDir, "users.csv"))).toBe(true);
      expect(fs.existsSync(path.join(outputDir, "users.json"))).toBe(false);
      cleanup();
    }, 20000);
  });

  describe("CLI seed determinism", () => {
    it("produces byte-for-byte identical output for same seed across CLI runs", () => {
      const dirA = path.join(outputDir, "run_a");
      const dirB = path.join(outputDir, "run_b");
      const dirC = path.join(outputDir, "run_c");

      fs.mkdirSync(dirA, { recursive: true });
      fs.mkdirSync(dirB, { recursive: true });
      fs.mkdirSync(dirC, { recursive: true });

      // Run A (seed 555)
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${dirA}" --seed 555 --format both --users 5 --orders 5 --trades 5 --ticks 5 --candles 5`);
      // Run B (seed 555)
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${dirB}" --seed 555 --format both --users 5 --orders 5 --trades 5 --ticks 5 --candles 5`);
      // Run C (seed 777)
      execSync(`npx --no-install tsx tools/data_generator.ts --output-dir "${dirC}" --seed 777 --format both --users 5 --orders 5 --trades 5 --ticks 5 --candles 5`);

      // A and B must match exactly
      const usersA = fs.readFileSync(path.join(dirA, "users.json"), "utf8");
      const usersB = fs.readFileSync(path.join(dirB, "users.json"), "utf8");
      expect(usersA).toBe(usersB);

      const ordersA = fs.readFileSync(path.join(dirA, "orders.json"), "utf8");
      const ordersB = fs.readFileSync(path.join(dirB, "orders.json"), "utf8");
      expect(ordersA).toBe(ordersB);

      const tradesA = fs.readFileSync(path.join(dirA, "trades.json"), "utf8");
      const tradesB = fs.readFileSync(path.join(dirB, "trades.json"), "utf8");
      expect(tradesA).toBe(tradesB);

      // C (seed 777) must not match A (seed 555)
      const usersC = fs.readFileSync(path.join(dirC, "users.json"), "utf8");
      expect(usersA).not.toBe(usersC);

      // Clean up tmp folders
      fs.rmSync(dirA, { recursive: true, force: true });
      fs.rmSync(dirB, { recursive: true, force: true });
      fs.rmSync(dirC, { recursive: true, force: true });
      cleanup();
    }, 30000);
  });
});
