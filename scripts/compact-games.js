const { createReadStream, createWriteStream, existsSync, mkdirSync } = require('fs');
const { dirname, join } = require('path');
const { parse } = require('csv-parse');

const inputPath = join(process.cwd(), 'data', 'games.csv');
const outputPath = join(process.cwd(), 'data', 'games.compact.csv');
const columns = [
  'AppID',
  'Name',
  'Price',
  'Genres',
  'Categories',
  'About the game',
  'Release date',
  'Positive',
  'Negative',
];

function normalizeCell(value, maxLength) {
  const text = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return typeof maxLength === 'number' ? text.slice(0, maxLength) : text;
}

function toCsvCell(value) {
  const text = String(value ?? '');
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

if (!existsSync(inputPath)) {
  console.error(`Raw dataset not found: ${inputPath}`);
  process.exit(1);
}

mkdirSync(dirname(outputPath), { recursive: true });

const output = createWriteStream(outputPath);
const parser = parse({
  columns: (headers) => headers.map((header) => header.trim()),
  skip_empty_lines: true,
  relax_quotes: true,
  relax_column_count: true,
});

let count = 0;

output.write(`${columns.map(toCsvCell).join(',')}\n`);

parser.on('data', (row) => {
  const name = normalizeCell(row.Name);
  if (!name) return;

  const compactRow = {
    AppID: normalizeCell(row.AppID),
    Name: name,
    Price: normalizeCell(row.Price) || '0',
    Genres: normalizeCell(row.Genres),
    Categories: normalizeCell(row.Categories),
    'About the game': normalizeCell(row['About the game'], 400),
    'Release date': normalizeCell(row['Release date']),
    Positive: normalizeCell(row.Positive) || '0',
    Negative: normalizeCell(row.Negative) || '0',
  };

  const line = `${columns.map((column) => toCsvCell(compactRow[column])).join(',')}\n`;
  if (!output.write(line)) {
    parser.pause();
    output.once('drain', () => parser.resume());
  }
  count += 1;
});

parser.on('error', (error) => {
  console.error(`Failed to compact dataset: ${error.message}`);
  process.exitCode = 1;
});

parser.on('end', () => {
  output.end(() => {
    console.log(`Wrote ${count} games to ${outputPath}`);
  });
});

createReadStream(inputPath).pipe(parser);
