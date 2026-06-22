# Fix for Issue #38: [$50 BOUNTY] [Typescript] Fix data_audit.ts broken --format both and input validation

// tools/data_generator.ts
import * as fs from 'fs';
import * as path from 'path';
import { program } from 'commander';

// Seeded random number generator for deterministic output
class SeededRNG {
  private seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  // Linear congruential generator
  next(): number {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  }

  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  nextFloat(min: number, max: number): number {
    return this.next() * (max - min) + min;
  }

  choice<T>(array: T[]): T {
    return array[Math.floor(this.next() * array.length)];
  }

  shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}

// Data schemas
interface UserData {
  id: string;
  name: string;
  email: string;
  age: number;
  active: boolean;
  createdAt: string;
}

interface TransactionData {
  id: string;
  userId: string;
  amount: number;
  currency: string;
  type: string;
  timestamp: string;
}

interface ProductData {
  id: string;
  name: string;
  price: number;
  category: string;
  inStock: boolean;
  rating: number;
}

type GeneratedData = UserData | TransactionData | ProductData;

// Data generators using instance RNG
class DataGenerator {
  private rng: SeededRNG;

  constructor(seed: number) {
    this.rng = new SeededRNG(seed);
  }

  private generateId(): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let id = '';
    for (let i = 0; i < 12; i++) {
      id += this.rng.choice(chars.split(''));
    }
    return id;
  }

  private generateName(): string {
    const firstNames = ['Alice', 'Bob', 'Charlie', 'Diana', 'Eve', 'Frank', 'Grace', 'Henry', 'Ivy', 'Jack'];
    const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez'];
    return `${this.rng.choice(firstNames)} ${this.rng.choice(lastNames)}`;
  }

  private generateEmail(name: string): string {
    const domains = ['example.com', 'test.org', 'sample.net', 'demo.io'];
    const cleanName = name.toLowerCase().replace(' ', '.');
    return `${cleanName}${this.rng.nextInt(1, 999)}@${this.rng.choice(domains)}`;
  }

  private generateDate(startYear: number = 2020, endYear: number = 2024): string {
    const year = this.rng.nextInt(startYear, endYear);
    const month = this.rng.nextInt(1, 12);
    const day = this.rng.nextInt(1, 28);
    const hour = this.rng.nextInt(0, 23);
    const minute = this.rng.nextInt(0, 59);
    const second = this.rng.nextInt(0, 59);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}Z`;
  }

  generateUser(): UserData {
    const name = this.generateName();
    return {
      id: this.generateId(),
      name,
      email: this.generateEmail(name),
      age: this.rng.nextInt(18, 80),
      active: this.rng.next() > 0.3,
      createdAt: this.generateDate()
    };
  }

  generateTransaction(userId?: string): TransactionData {
    const currencies = ['USD', 'EUR', 'GBP', 'JPY', 'CAD'];
    const types = ['purchase', 'refund', 'transfer', 'withdrawal', 'deposit'];
    return {
      id: this.generateId(),
      userId: userId || this.generateId(),
      amount: Math.round(this.rng.nextFloat(1, 10000) * 100) / 100,
      currency: this.rng.choice(currencies),
      type: this.rng.choice(types),
      timestamp: this.generateDate()
    };
  }

  generateProduct(): ProductData {
    const categories = ['Electronics', 'Clothing', 'Books', 'Home', 'Sports', 'Toys', 'Food', 'Health'];
    const adjectives = ['Premium', 'Basic', 'Deluxe', 'Pro', 'Ultra', 'Mini', 'Mega', 'Super'];
    const nouns = ['Widget', 'Gadget', 'Tool', 'Device', 'Item', 'Product', 'Thing', 'Object'];
    return {
      id: this.generateId(),
      name: `${this.rng.choice(adjectives)} ${this.rng.choice(nouns)}`,
      price: Math.round(this.rng.nextFloat(0.99, 999.99) * 100) / 100,
      category: this.rng.choice(categories),
      inStock: this.rng.next() > 0.2,
      rating: Math.round(this.rng.nextFloat(1, 5) * 10) / 10
    };
  }

  generateData(schema: string, count: number): GeneratedData[] {
    const data: GeneratedData[] = [];
    for (let i = 0; i < count; i++) {
      switch (schema) {
        case 'user':
          data.push(this.generateUser());
          break;
        case 'transaction':
          data.push(this.generateTransaction());
          break;
        case 'product':
          data.push(this.generateProduct());
          break;
        default:
          throw new Error(`Unknown schema: ${schema}`);
      }
    }
    return data;
  }
}

// Output formatters
function toJSON(data: GeneratedData[]): string {
  return JSON.stringify(data, null, 2);
}

function toCSV(data: GeneratedData[]): string {
  if (data.length === 0) return '';
  
  const headers = Object.keys(data[0]);
  const rows = data.map(item => 
    headers.map(header => {
      const value = (item as Record<string, unknown>)[header];
      if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
        return `"${value.replace(/"/g, '""')}"`;
      }
      return String(value);
    }).join(',')
  );
  
  return [headers.join(','), ...rows].join('\n');
}

// File writers
function writeJSON(data: GeneratedData[], outputPath: string): void {
  const jsonPath = outputPath.endsWith('.json') ? outputPath : `${outputPath}.json`;
  fs.writeFileSync(jsonPath, toJSON(data), 'utf-8');
  console.log(`JSON written to: ${jsonPath}`);
}

function writeCSV(data: GeneratedData[], outputPath: string): void {
  const csvPath = outputPath.endsWith('.csv') ? outputPath : `${outputPath}.csv`;
  fs.writeFileSync(csvPath, toCSV(data), 'utf-8');
  console.log(`CSV written to: ${csvPath}`);
}

// Validation helpers
function validateNonNegativeInteger(value: string, name: string): number {
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    throw new Error(`${name} must be a valid integer, got: ${value}`);
  }
  if (parsed < 0) {
    throw new Error(`${name} must be a non-negative integer, got: ${parsed}`);
  }
  return parsed;
}

// Export types for format
type OutputFormat = 'json' | 'csv' | 'both';

interface GeneratorOptions {
  schema: string;
  count: number;
  output: string;
  format: OutputFormat;
  seed?: number;
}

// Main generation function
export function generateAndWrite(options: GeneratorOptions): { jsonPath?: string; csvPath?: string } {
  const { schema, count, output, format, seed } = options;
  
  const actualSeed = seed ?? Date.now();
  const generator = new DataGenerator(actualSeed);
  const data = generator.generateData(schema, count);
  
  const result: { jsonPath?: string; csvPath?: string } = {};
  const basePath = output.replace(/\.(json|csv)$/, '');
  
  // FIX: Properly handle 'both' format - write BOTH files
  if (format === 'json' || format === 'both') {
    const jsonPath = `${basePath}.json`;
    writeJSON(data, jsonPath);
    result.jsonPath = jsonPath;
  }
  
  if (format === 'csv' || format === 'both') {
    const csvPath = `${basePath}.csv`;
    writeCSV(data, csvPath);
    result.csvPath = csvPath;
  }
  
  return result;
}

// CLI setup
export function setupCLI(): typeof program {
  program
    .name('data_generator')
    .description('Generate test data in various formats')
    .version('1.0.0');

  program
    .requiredOption('-s, --schema <type>', 'Data schema to generate (user, transaction, product)')
    .requiredOption('-c, --count <number>', 'Number of records to generate')
    .requiredOption('-o, --output <path>', 'Output file path (without extension for --format both)')
    .option('-f, --format <type>', 'Output format: json, csv, or both', 'json')
    .option('--seed <number>', 'Random seed for deterministic output')
    .action((options) => {
      try {
        // Validate count as non-negative integer
        const count = validateNonNegativeInteger(options.count, 'count');
        
        // Validate format
        const validFormats: OutputFormat[] = ['json', 'csv', 'both'];
        const format = options.format.toLowerCase() as OutputFormat;
        if (!validFormats.includes(format)) {
          console.error(`Error: format must be one of: ${validFormats.join(', ')}`);
          process.exit(1);
        }
        
        // Validate schema
        const validSchemas = ['user', 'transaction', 'product'];
        if (!validSchemas.includes(options.schema)) {
          console.error(`Error: schema must be one of: ${validSchemas.join(', ')}`);
          process.exit(1);
        }
        
        // Parse seed if provided
        let seed: number | undefined;
        if (options.seed !== undefined) {
          seed = validateNonNegativeInteger(options.seed, 'seed');
        }
        
        generateAndWrite({
          schema: options.schema,
          count,
          output: options.output,
          format,
          seed
        });
        
      } catch (error) {
        if (error instanceof Error) {
          console.error(`Error: ${error.message}`);
        } else {
          console.error('An unknown error occurred');
        }
        process.exit(1);
      }
    });

  return program;
}

// Run CLI if executed directly
if (require.main === module) {
  setupCLI().parse(process.argv);
}

// Exports for testing
export { DataGenerator, SeededRNG, toJSON, toCSV, validateNonNegativeInteger };
export type { UserData, TransactionData, ProductData, GeneratedData };