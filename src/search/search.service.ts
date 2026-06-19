import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { join } from 'path';
import { createReadStream, existsSync } from 'fs';
import { parse } from 'csv-parse';
import MiniSearch from 'minisearch';

export interface Game {
  id: string;
  name: string;
  price: string;
  genres: string;
  categories: string;
  about: string;
  releaseDate: string;
  headerImage: string;
  positive: string;
  negative: string;
}

@Injectable()
export class SearchService implements OnModuleInit {
  private readonly logger = new Logger(SearchService.name);
  private miniSearch!: MiniSearch;
  private games: Game[] = [];

  async onModuleInit() {
    this.miniSearch = new MiniSearch({
      fields: ['name', 'genres', 'about'],
      storeFields: [
        'id',
        'name',
        'price',
        'genres',
        'categories',
        'releaseDate',
        'headerImage',
        'positive',
        'negative',
      ],
      idField: 'id',
      searchOptions: {
        boost: { name: 3, genres: 1.5, about: 1 },
      },
    });

    await this.loadCSV();
  }

  private loadCSV(): Promise<void> {
    return new Promise((resolve, reject) => {
      const compactCsvPath = join(process.cwd(), 'data', 'games.compact.csv');
      const csvPath = existsSync(compactCsvPath)
        ? compactCsvPath
        : join(process.cwd(), 'data', 'games.csv');
      const records: Game[] = [];

      createReadStream(csvPath)
        .pipe(
          parse({
            columns: (headers: string[]) => headers.map((h) => h.trim()),
            skip_empty_lines: true,
            relax_quotes: true,
            relax_column_count: true,
          }),
        )
        .on('data', (row: any) => {
          const name = (row['Name'] || '').trim();
          if (!name) return;

          const appId = (row['AppID'] || '').trim();
          const headerImage = appId
            ? `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`
            : '';

          records.push({
            id: appId || String(records.length),
            name,
            price: (row['Price'] || '0').trim(),
            genres: (row['Genres'] || '').trim(),
            categories: (row['Categories'] || '').trim(),
            about: (row['About the game'] || '').substring(0, 400).trim(),
            releaseDate: (row['Release date'] || '').trim(),
            headerImage,
            positive: (row['Positive'] || '0').trim(),
            negative: (row['Negative'] || '0').trim(),
          });
        })
        .on('end', () => {
          this.games = records;
          this.miniSearch.addAll(records);
          this.logger.log(`Loaded ${records.length} games from ${csvPath}`);
          resolve();
        })
        .on('error', (err) => {
          this.logger.error('Failed to load CSV', err);
          reject(err);
        });
    });
  }

  search(query: string, genre?: string): Game[] {
    let results: Game[];

    if (!query || query.trim() === '') {
      results = [...this.games].sort((a, b) => {
        const aTotal = parseInt(a.positive) + parseInt(a.negative);
        const bTotal = parseInt(b.positive) + parseInt(b.negative);
        return bTotal - aTotal;
      });
    } else {
      const hits = this.miniSearch.search(query, { fuzzy: 0.2, prefix: true });
      const idMap = new Map(hits.map((h) => [String(h.id), h.score]));
      results = this.games
        .filter((g) => idMap.has(g.id))
        .sort((a, b) => (idMap.get(b.id) ?? 0) - (idMap.get(a.id) ?? 0));
    }

    if (genre && genre !== 'all') {
      results = results.filter((g) =>
        g.genres.toLowerCase().includes(genre.toLowerCase()),
      );
    }

    return results.slice(0, 200);
  }

  getGenres(): string[] {
    const genreSet = new Set<string>();
    for (const game of this.games) {
      if (!game.genres) continue;
      game.genres.split(',').forEach((g) => {
        const trimmed = g.trim();
        if (trimmed) genreSet.add(trimmed);
      });
    }
    return Array.from(genreSet).sort();
  }
}
