import { FileStore } from "@/lib/db/json-store";
import { PostgresStore } from "@/lib/db/pg-store";
import type { ClaimReadyStore } from "@/lib/db/store";

const globalForStore = globalThis as unknown as { __claimreadyStore?: ClaimReadyStore };

export function getStore(): ClaimReadyStore {
  if (!globalForStore.__claimreadyStore) {
    globalForStore.__claimreadyStore = process.env.DATABASE_URL ? new PostgresStore() : new FileStore();
  }
  return globalForStore.__claimreadyStore;
}

export function storeDriver(): "postgres" | "file" {
  return getStore().driver;
}
