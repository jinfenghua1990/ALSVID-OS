export function siteSearchTextValues(value: unknown): string[];
export function siteSearchRows<T extends { locale: string; path: string }>(rows: T[], locale: string): T[];
export function siteSearchBatches<T>(rows: T[], size?: number): T[][];
export function siteSearchExcerpt(values: string[], query: string): string;
export function normalizeSiteSearchQuery(value: unknown): string;
