export type IndexCounts = {sessions: number; messages: number; ready: number};
export type IndexOperations = {
  health: 'green' | 'yellow' | 'red' | null;
  active_shards: number | null;
  total_shards: number | null;
  unassigned_shards: number | null;
  store_bytes: number | null;
  documents: number | null;
  deleted_documents: number | null;
  search_queries: number | null;
  index_operations: number | null;
};
export type SearchStatus = {
  state: 'available' | 'unconfigured' | 'unavailable';
  checked_at: string;
  limited: boolean;
  visible: {sessions: number; messages: number};
  indexed: IndexCounts | null;
  operations?: IndexOperations;
  dashboards_url?: string;
};
