// The Supabase version of the Shelf store (see lib/shelfSync.ts for the rules it follows).
// Every query is limited to the signed-in user's own rows, and the database rules check it again.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Product } from '@/lib/types';
import type { ShelfEntry } from '@/lib/shelf';
import { makeCustomProduct } from '@/lib/custom';
import { SyncNetworkError, SyncRejectedError, entryToRow, rowToEntry, type RemoteProduct, type ShelfRow, type ShelfStore } from '@/lib/shelfSync';

const SHELF_COLUMNS = 'product_id, status, routine, left_pct, watch_from, version';

/** Turns a Supabase error into one of ours: a network problem (keep and retry) or a refusal (show it). */
function classify(err: unknown): never {
  const e = err as { message?: string; code?: string } | null;
  const message = e?.message ?? '';
  if (err instanceof TypeError || /failed to fetch|network|load failed|offline/i.test(message)) throw new SyncNetworkError(message);
  throw new SyncRejectedError(message || 'The database refused this change');
}

export function makeSupabaseStore(db: SupabaseClient, userId: string): ShelfStore {
  return {
    async getShelfRow(productId) {
      const { data, error } = await db.from('saved_products').select(SHELF_COLUMNS).eq('user_id', userId).eq('product_id', productId).maybeSingle();
      if (error) classify(error);
      return (data as ShelfRow | null) ?? null;
    },

    async updateShelfRow(productId, entry, version) {
      const { data, error } = await db
        .from('saved_products')
        .update(entryToRow(entry))
        .eq('user_id', userId)
        .eq('product_id', productId)
        .eq('version', version)
        .select('version');
      if (error) classify(error);
      const rows = (data ?? []) as { version: number }[];
      return rows.length > 0 ? rows[0].version : null;
    },

    async insertShelfRow(productId, entry) {
      const { data, error } = await db
        .from('saved_products')
        .insert({ user_id: userId, product_id: productId, ...entryToRow(entry) })
        .select('version');
      if (error) {
        if ((error as { code?: string }).code === '23505') return null; // already exists
        classify(error);
      }
      const rows = (data ?? []) as { version: number }[];
      return rows.length > 0 ? rows[0].version : null;
    },

    async deleteShelfRow(productId, version) {
      const { data, error } = await db.from('saved_products').delete().eq('user_id', userId).eq('product_id', productId).eq('version', version).select('product_id');
      if (error) classify(error);
      return (data ?? []).length > 0;
    },

    async addProduct(product, entry: ShelfEntry) {
      const { data, error } = await db.rpc('add_user_product', {
        p: {
          id: product.id,
          brand: product.brand,
          name: product.name,
          category: product.category,
          size: product.size ?? null,
          ingredients: product.ingredients ?? null,
        },
        shelf_status: entry.status,
        shelf_routine: entry.routine,
        shelf_left: entry.left ?? null,
      });
      if (error) classify(error);
      const id = String(data);
      const { data: row, error: readErr } = await db.from('products').select('updated_at').eq('id', id).maybeSingle();
      if (readErr) classify(readErr);
      return { id, updatedAt: (row as { updated_at?: string } | null)?.updated_at ?? null };
    },

    async updateProduct(product, baseUpdatedAt) {
      let q = db
        .from('products')
        .update({ brand: product.brand, name: product.name, category: product.category, size: product.size ?? null, ingredients: product.ingredients ?? null })
        .eq('id', product.id)
        .eq('owner_id', userId);
      if (baseUpdatedAt !== null) q = q.eq('updated_at', baseUpdatedAt);
      const { data, error } = await q.select('updated_at');
      if (error) classify(error);
      const rows = (data ?? []) as { updated_at: string }[];
      return rows.length > 0 ? rows[0].updated_at : null;
    },

    async deleteProduct(productId) {
      const { error } = await db.from('products').delete().eq('id', productId).eq('owner_id', userId);
      if (error) classify(error);
    },
  };
}

/** Everything the user has on the Shelf and every product they added, as the database has it now. */
export async function loadRemoteShelf(db: SupabaseClient, userId: string): Promise<{ rows: ShelfRow[]; products: { product: Product; updatedAt: string }[] }> {
  const rowsRes = await db.from('saved_products').select(SHELF_COLUMNS).eq('user_id', userId);
  if (rowsRes.error) classify(rowsRes.error);
  const prodRes = await db
    .from('products')
    .select('id, brand, name, category, size, ingredients, updated_at')
    .eq('owner_id', userId)
    .eq('source', 'user');
  if (prodRes.error) classify(prodRes.error);
  const products = ((prodRes.data ?? []) as RemoteProduct[]).map((r) => ({
    product: makeCustomProduct({ brand: r.brand, name: r.name, category: r.category, size: r.size ?? undefined, ingredients: r.ingredients ?? undefined }, r.id),
    updatedAt: r.updated_at,
  }));
  return { rows: (rowsRes.data ?? []) as ShelfRow[], products };
}

export { rowToEntry };
