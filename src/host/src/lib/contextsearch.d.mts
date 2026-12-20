export function fuseSessionRanks(keyword: string[], related: string[]): string[];
export function exactUnionCount(input: {
  keywordTotal?: {value: number; relation: 'eq' | 'gte'};
  relatedIds: string[];
  overlap?: number;
}): number | null;
