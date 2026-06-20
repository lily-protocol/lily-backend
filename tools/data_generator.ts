import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";

// ---------------------------------------------------------------------------
// DATA TYPES
// ---------------------------------------------------------------------------
export interface Instrument {
  symbol: string;
  base: string;
  quote: string;
  type: string;
  tick_size: number;
  lot_size: number;
  price: number;
  vol: number;
}

export interface UserPreferences {
  theme: string;
  language: string;
  timezone: string;
  notifications: {
    email: boolean;
    push: boolean;
  };
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  mfa_enabled: boolean;
  email_verified: boolean;
  created_at: string;
  last_login: string;
  phone: string;
  preferences: UserPreferences;
}

export interface Order {
  id: string;
  client_order_id: string;
  user_id: string;
  instrument: string;
  side: string;
  type: string;
  price: number | null;
  quantity: number;
  time_in_force: string;
  status: string;
  filled_quantity: number;
  avg_fill_price: number | null;
  created_at: string;
  updated_at: string;
}

export interface Trade {
  id: string;
  instrument: string;
  price: number;
  quantity: number;
  total: number;
  side: string;
  timestamp: string;
  buyer: string;
  seller: string;
  buyer_fee: number;
  seller_fee: number;
}

export interface Tick {
  instrument: string;
  price: number;
  bid: number;
  ask: number;
  volume: number;
  timestamp: number;
}

export interface Candle {
  instrument: string;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface ParsedCLIArguments {
  "output-dir": string;
  seed: string;
  users: string;
  orders: string;
  trades: string;
  ticks: string;
  candles: string;
  json?: boolean;
  csv?: boolean;
  format: string;
}

// ---------------------------------------------------------------------------
// SEEDABLE RANDOM NUMBER GENERATOR (Mulberry32)
// ---------------------------------------------------------------------------
export class SeededRandom {
  private nextNextGaussian: number | null = null;
  private seedState: number;

  constructor(seed: number) {
    this.seedState = seed;
  }

  random(): number {
    let t = (this.seedState += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  uniform(min: number, max: number): number {
    return min + this.random() * (max - min);
  }

  randint(min: number, max: number): number {
    return Math.floor(this.uniform(min, max + 1));
  }

  choice<T>(array: T[]): T {
    const idx = Math.floor(this.random() * array.length);
    return array[idx]!;
  }

  expovariate(lambd: number): number {
    return -Math.log(1.0 - this.random()) / lambd;
  }

  gauss(mu: number, sigma: number): number {
    let y1: number;
    let x1: number, x2: number, w: number;

    if (this.nextNextGaussian !== null) {
      y1 = this.nextNextGaussian;
      this.nextNextGaussian = null;
    } else {
      do {
        x1 = 2.0 * this.random() - 1.0;
        x2 = 2.0 * this.random() - 1.0;
        w = x1 * x1 + x2 * x2;
      } while (w >= 1.0);

      w = Math.sqrt((-2.0 * Math.log(w)) / w);
      y1 = x1 * w;
      this.nextNextGaussian = x2 * w;
    }

    return mu + y1 * sigma;
  }
}

// ---------------------------------------------------------------------------
// CONSTANTS
// ---------------------------------------------------------------------------
const INSTRUMENTS: Instrument[] = [
  { symbol: "BTC/USD", base: "BTC", quote: "USD", type: "crypto", tick_size: 0.01, lot_size: 0.0001, price: 50000.0, vol: 0.5 },
  { symbol: "ETH/USD", base: "ETH", quote: "USD", type: "crypto", tick_size: 0.01, lot_size: 0.001, price: 3000.0, vol: 5.0 },
  { symbol: "SOL/USD", base: "SOL", quote: "USD", type: "crypto", tick_size: 0.001, lot_size: 0.01, price: 120.0, vol: 50.0 },
  { symbol: "AVAX/USD", base: "AVAX", quote: "USD", type: "crypto", tick_size: 0.001, lot_size: 0.01, price: 35.0, vol: 100.0 },
  { symbol: "LINK/USD", base: "LINK", quote: "USD", type: "crypto", tick_size: 0.001, lot_size: 0.1, price: 15.0, vol: 200.0 },
  { symbol: "AAPL", base: "AAPL", quote: "USD", type: "stock", tick_size: 0.01, lot_size: 1, price: 180.0, vol: 1000.0 },
  { symbol: "GOOGL", base: "GOOGL", quote: "USD", type: "stock", tick_size: 0.01, lot_size: 1, price: 140.0, vol: 800.0 },
  { symbol: "MSFT", base: "MSFT", quote: "USD", type: "stock", tick_size: 0.01, lot_size: 1, price: 380.0, vol: 500.0 },
  { symbol: "TSLA", base: "TSLA", quote: "USD", type: "stock", tick_size: 0.01, lot_size: 1, price: 240.0, vol: 2000.0 },
  { symbol: "AMZN", base: "AMZN", quote: "USD", type: "stock", tick_size: 0.01, lot_size: 1, price: 150.0, vol: 1200.0 },
];

const ORDER_SIDES = ["buy", "sell"];
const ORDER_TYPES = ["market", "limit", "stop", "stop_limit"];
const ORDER_STATUSES = ["new", "filled", "partially_filled", "cancelled", "rejected", "expired"];
const TIME_IN_FORCE = ["gtc", "ioc", "fok", "day"];

const FIRST_NAMES = [
  "Alice", "Bob", "Charlie", "Diana", "Eve", "Frank", "Grace", "Hank",
  "Ivy", "Jack", "Kate", "Leo", "Mia", "Noah", "Olivia", "Paul",
  "Quinn", "Rose", "Sam", "Tina", "Uma", "Victor", "Wendy", "Xander",
  "Yuki", "Zara", "Aiden", "Bella", "Carlos", "Daisy", "Elijah", "Fiona",
];

const LAST_NAMES = [
  "Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller",
  "Davis", "Rodriguez", "Martinez", "Hernandez", "Lopez", "Gonzalez",
  "Wilson", "Anderson", "Thomas", "Taylor", "Moore", "Jackson", "Martin",
  "Lee", "Perez", "Thompson", "White", "Harris", "Sanchez", "Clark",
  "Ramirez", "Lewis", "Robinson", "Walker", "Young", "Allen", "King",
  "Wright", "Scott", "Torres", "Hill", "Green", "Adams", "Baker", "Nelson",
  "Carter", "Mitchell", "Roberts", "Turner", "Phillips", "Campbell",
];

const DOMAINS = [
  "example.com", "test.org", "demo.net", "sample.io", "mock.dev",
  "fictitious.co", "imaginary.app", "pretend.tech", "dummy.biz",
  "simulated.com", "testmail.com", "inbox.test",
];

function roundToTick(value: number, tickSize: number): number {
  return Math.round(value / tickSize) * tickSize;
}

// ---------------------------------------------------------------------------
// DATA GENERATOR CLASS
// ---------------------------------------------------------------------------
export class DataGenerator {
  public random: SeededRandom;
  public instruments = INSTRUMENTS;
  public users: User[] = [];
  public orders: Order[] = [];
  public trades: Trade[] = [];
  public ticks: Record<string, Tick[]> = {};
  public user_counter = 0;
  public order_counter = 0;
  public trade_counter = 0;

  constructor(seed: number = 42) {
    this.random = new SeededRandom(seed);
  }

  private randomPhone(): string {
    return `+1-${this.random.randint(200, 999)}-${this.random.randint(100, 999)}-${this.random.randint(1000, 9999)}`;
  }

  private randomEmail(first: string, last: string): string {
    const domain = this.random.choice(DOMAINS);
    const pattern = this.random.choice([
      `${first.toLowerCase()}.${last.toLowerCase()}`,
      `${first.toLowerCase()}${last.toLowerCase()}`,
      `${first[0].toLowerCase()}${last.toLowerCase()}`,
      `${last.toLowerCase()}.${first.toLowerCase()}`,
      `${first.toLowerCase()}${this.random.randint(1, 999)}`,
    ]);
    return `${pattern}@${domain}`;
  }

  private randomDatetime(startYear: number = 2023, endYear: number = 2024): Date {
    const start = new Date(Date.UTC(startYear, 0, 1, 0, 0, 0));
    const end = new Date(Date.UTC(endYear, 11, 31, 23, 59, 59));
    const deltaSeconds = (end.getTime() - start.getTime()) / 1000;
    const randomSeconds = this.random.randint(0, deltaSeconds);
    return new Date(start.getTime() + randomSeconds * 1000);
  }

  generateUsers(count: number = 50): User[] {
    this.users = [];
    for (let i = 0; i < count; i++) {
      this.user_counter += 1;
      const first = this.random.choice(FIRST_NAMES);
      const last = this.random.choice(LAST_NAMES);
      const user: User = {
        id: `user_${String(this.user_counter).padStart(4, "0")}`,
        email: this.randomEmail(first, last),
        name: `${first} ${last}`,
        role: this.random.choice(["trader", "trader", "trader", "admin", "analyst", "viewer"]),
        status: this.random.choice(["active", "active", "active", "active", "inactive"]),
        mfa_enabled: this.random.random() < 0.3,
        email_verified: this.random.random() < 0.95,
        created_at: this.randomDatetime().toISOString(),
        last_login: this.randomDatetime(2024, 2024).toISOString(),
        phone: this.randomPhone(),
        preferences: {
          theme: this.random.choice(["dark", "light"]),
          language: "en",
          timezone: "America/New_York",
          notifications: {
            email: true,
            push: this.random.random() < 0.5,
          },
        },
      };
      this.users.push(user);
    }
    return this.users;
  }

  generateOrders(count: number = 200): Order[] {
    if (this.users.length === 0) {
      this.generateUsers(20);
    }

    this.orders = [];
    for (let i = 0; i < count; i++) {
      this.order_counter += 1;
      const instrument = this.random.choice(this.instruments);
      const user = this.random.choice(this.users);
      const side = this.random.choice(ORDER_SIDES);
      const order_type = this.random.choice(ORDER_TYPES);
      let price = instrument.price * (1 + this.random.uniform(-0.05, 0.05));
      price = roundToTick(price, instrument.tick_size);
      const quantity = roundToTick(
        this.random.expovariate(1.0 / instrument.vol),
        instrument.lot_size
      );

      const order: Order = {
        id: `ord_${String(this.order_counter).padStart(6, "0")}`,
        client_order_id: `client_${String(this.order_counter).padStart(6, "0")}`,
        user_id: user.id,
        instrument: instrument.symbol,
        side: side,
        type: order_type,
        price: order_type !== "market" ? Number(price.toFixed(4)) : null,
        quantity: Number(quantity.toFixed(6)),
        time_in_force: this.random.choice(TIME_IN_FORCE),
        status: this.random.choice(ORDER_STATUSES),
        filled_quantity: 0,
        avg_fill_price: null,
        created_at: this.randomDatetime().toISOString(),
        updated_at: this.randomDatetime(2024, 2024).toISOString(),
      };
      this.orders.push(order);
    }

    return this.orders;
  }

  generateTrades(count: number = 500): Trade[] {
    if (this.users.length === 0) {
      this.generateUsers(20);
    }

    this.trades = [];
    for (let i = 0; i < count; i++) {
      this.trade_counter += 1;
      const instrument = this.random.choice(this.instruments);
      const side = this.random.choice(ORDER_SIDES);
      let price = instrument.price * (1 + this.random.uniform(-0.02, 0.02));
      price = roundToTick(price, instrument.tick_size);
      const quantity = roundToTick(
        this.random.expovariate(1.0 / instrument.vol),
        instrument.lot_size
      );

      const trade: Trade = {
        id: `trade_${String(this.trade_counter).padStart(6, "0")}`,
        instrument: instrument.symbol,
        price: Number(price.toFixed(4)),
        quantity: Number(quantity.toFixed(6)),
        total: Number((price * quantity).toFixed(2)),
        side: side,
        timestamp: this.randomDatetime(2024, 2024).toISOString(),
        buyer: this.random.choice(this.users).id,
        seller: this.random.choice(this.users).id,
        buyer_fee: Number((price * quantity * 0.001).toFixed(2)),
        seller_fee: Number((price * quantity * 0.001).toFixed(2)),
      };
      this.trades.push(trade);
    }

    return this.trades;
  }

  generateTicks(instrumentSymbol: string, count: number = 1000): Tick[] {
    const instrument = this.instruments.find((i) => i.symbol === instrumentSymbol);
    if (!instrument) {
      throw new Error(`Instrument not found: ${instrumentSymbol}`);
    }
    const ticks: Tick[] = [];
    let price = instrument.price;

    const baseTime = 1718870400000 - count * 1000;

    for (let i = 0; i < count; i++) {
      const change = price * this.random.gauss(0, 0.002);
      price = price + change;
      price = roundToTick(price, instrument.tick_size);
      price = Math.max(price, instrument.tick_size);

      const tick: Tick = {
        instrument: instrumentSymbol,
        price: Number(price.toFixed(4)),
        bid: Number(
          roundToTick(
            price - instrument.tick_size * this.random.randint(1, 5),
            instrument.tick_size
          ).toFixed(4)
        ),
        ask: Number(
          roundToTick(
            price + instrument.tick_size * this.random.randint(1, 5),
            instrument.tick_size
          ).toFixed(4)
        ),
        volume: Number(this.random.expovariate(1.0 / instrument.vol).toFixed(4)),
        timestamp: baseTime + i * 1000,
      };
      ticks.push(tick);
    }

    this.ticks[instrumentSymbol] = ticks;
    return ticks;
  }

  generateCandles(
    instrumentSymbol: string,
    intervalMinutes: number = 60,
    count: number = 500
  ): Candle[] {
    const instrument = this.instruments.find((i) => i.symbol === instrumentSymbol);
    if (!instrument) {
      throw new Error(`Instrument not found: ${instrumentSymbol}`);
    }
    const candles: Candle[] = [];
    let price = instrument.price;
    const now = 1718870400000;
    const intervalMs = intervalMinutes * 60 * 1000;

    for (let i = 0; i < count; i++) {
      const openPrice = price;
      const highPrice = openPrice * (1 + Math.abs(this.random.gauss(0, 0.01)));
      const lowPrice = openPrice * (1 - Math.abs(this.random.gauss(0, 0.01)));
      const closePrice = this.random.uniform(lowPrice, highPrice);
      price = closePrice;

      const candle: Candle = {
        instrument: instrumentSymbol,
        time: now - (count - i) * intervalMs,
        open: Number(openPrice.toFixed(2)),
        high: Number(highPrice.toFixed(2)),
        low: Number(lowPrice.toFixed(2)),
        close: Number(closePrice.toFixed(2)),
        volume: Number(this.random.expovariate(0.001).toFixed(2)),
      };
      candles.push(candle);
    }

    return candles;
  }

  exportJson(filepath: string, data: unknown): void {
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2), "utf8");
    console.log(`Exported ${filepath} (${fs.statSync(filepath).size} bytes)`);
  }

  exportCsv(filepath: string, data: Record<string, unknown>[], fieldnames?: string[]): void {
    if (!data || data.length === 0) {
      console.log(`No data to export for ${filepath}`);
      return;
    }

    const headers = fieldnames || Object.keys(data[0]!);
    const rows = [headers.join(",")];

    for (const item of data) {
      const values = headers.map((h) => {
        let val = item[h];
        if (val === null || val === undefined) {
          return "";
        }
        if (typeof val === "object") {
          val = JSON.stringify(val);
        }
        const valStr = String(val);
        if (valStr.includes(",") || valStr.includes('"') || valStr.includes("\n")) {
          return `"${valStr.replace(/"/g, '""')}"`;
        }
        return valStr;
      });
      rows.push(values.join(","));
    }

    fs.writeFileSync(filepath, rows.join("\n") + "\n", "utf8");
    console.log(`Exported ${filepath} (${fs.statSync(filepath).size} bytes, ${data.length} rows)`);
  }
}

// ---------------------------------------------------------------------------
// COMMAND LINE INTERFACE & MAIN ENTRYPOINT
// ---------------------------------------------------------------------------
export function main(): void {
  let values: ParsedCLIArguments;
  try {
    const parsed = parseArgs({
      options: {
        "output-dir": { type: "string", short: "o", default: "./test_data" },
        seed: { type: "string", default: "42" },
        users: { type: "string", default: "50" },
        orders: { type: "string", default: "200" },
        trades: { type: "string", default: "500" },
        ticks: { type: "string", default: "1000" },
        candles: { type: "string", default: "500" },
        json: { type: "boolean" },
        csv: { type: "boolean" },
        format: { type: "string", default: "json" },
      },
    });
    values = parsed.values as unknown as ParsedCLIArguments;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Error parsing arguments: ${message}`);
    process.exit(1);
  }

  const outputDir = values["output-dir"] || "./test_data";
  const seed = parseInt(values.seed || "42", 10);
  const userCount = parseInt(values.users || "50", 10);
  const orderCount = parseInt(values.orders || "200", 10);
  const tradeCount = parseInt(values.trades || "500", 10);
  const tickCount = parseInt(values.ticks || "1000", 10);
  const candleCount = parseInt(values.candles || "500", 10);

  // Validate negative inputs
  if (isNaN(seed)) {
    console.error("Error: --seed must be a valid integer");
    process.exit(1);
  }
  if (isNaN(userCount) || userCount < 0) {
    console.error("Error: --users count cannot be negative");
    process.exit(1);
  }
  if (isNaN(orderCount) || orderCount < 0) {
    console.error("Error: --orders count cannot be negative");
    process.exit(1);
  }
  if (isNaN(tradeCount) || tradeCount < 0) {
    console.error("Error: --trades count cannot be negative");
    process.exit(1);
  }
  if (isNaN(tickCount) || tickCount < 0) {
    console.error("Error: --ticks count cannot be negative");
    process.exit(1);
  }
  if (isNaN(candleCount) || candleCount < 0) {
    console.error("Error: --candles count cannot be negative");
    process.exit(1);
  }

  // Handle format determination
  let outputFormat = values.format || "json";
  if (values.json && values.csv) {
    outputFormat = "both";
  } else if (values.json) {
    outputFormat = "json";
  } else if (values.csv) {
    outputFormat = "csv";
  }

  if (outputFormat !== "json" && outputFormat !== "csv" && outputFormat !== "both") {
    console.error("Error: --format must be one of: 'json', 'csv', 'both'");
    process.exit(1);
  }

  const gen = new DataGenerator(seed);
  fs.mkdirSync(outputDir, { recursive: true });

  console.log(`Generating test data with seed ${seed}...`);

  const users = gen.generateUsers(userCount);
  console.log(`  Users: ${users.length}`);

  const orders = gen.generateOrders(orderCount);
  console.log(`  Orders: ${orders.length}`);

  const trades = gen.generateTrades(tradeCount);
  console.log(`  Trades: ${trades.length}`);

  const allTicks: Record<string, Tick[]> = {};
  for (const inst of gen.instruments) {
    const ticks = gen.generateTicks(inst.symbol, tickCount);
    allTicks[inst.symbol] = ticks;
    console.log(`  Ticks (${inst.symbol}): ${ticks.length}`);
  }

  const allCandles: Record<string, Candle[]> = {};
  for (const inst of gen.instruments) {
    for (const interval of [1, 5, 15, 60, 240, 1440]) {
      const candles = gen.generateCandles(inst.symbol, interval, candleCount);
      const key = `${inst.symbol}_${interval}min`;
      allCandles[key] = candles;
    }
  }

  // Export
  if (outputFormat === "json" || outputFormat === "both") {
    gen.exportJson(path.join(outputDir, "users.json"), users);
    gen.exportJson(path.join(outputDir, "orders.json"), orders);
    gen.exportJson(path.join(outputDir, "trades.json"), trades);
    gen.exportJson(path.join(outputDir, "ticks.json"), allTicks);
    gen.exportJson(path.join(outputDir, "candles.json"), allCandles);
    gen.exportJson(path.join(outputDir, "instruments.json"), gen.instruments);
  }

  if (outputFormat === "csv" || outputFormat === "both") {
    gen.exportCsv(path.join(outputDir, "users.csv"), users as unknown as Record<string, unknown>[]);
    gen.exportCsv(path.join(outputDir, "orders.csv"), orders as unknown as Record<string, unknown>[]);
    gen.exportCsv(path.join(outputDir, "trades.csv"), trades as unknown as Record<string, unknown>[]);
  }

  console.log(`\nAll data generated in ${outputDir}/`);
}

if (require.main === module) {
  main();
}
