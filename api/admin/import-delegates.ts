import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { requireAdmin } from '../_lib/supabaseAdmin.js';

// .strict() rejects ANY extra PII fields (phone, email, college, etc.) at the API wall.
const DelegateMinimalSchema = z
  .object({
    ref: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^(KACT|KPAS|KPGD|KORG)-\d{4,6}$/),
    numeric_id: z
      .string()
      .trim()
      .regex(/^\d{4,6}$/),
    name: z.string().trim().min(1).max(160),
  })
  .strict();

const ImportBodySchema = z
  .object({
    mode: z.enum(['dry_run', 'commit']),
    delegates: z.array(DelegateMinimalSchema).min(1).max(5000),
  })
  .strict();

function parseBody(body: unknown): unknown {
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const ctx = await requireAdmin(req, res);
  if (!ctx) return;
  const { admin } = ctx;

  res.setHeader('Cache-Control', 'no-store');

  const parsed = ImportBodySchema.safeParse(parseBody(req.body));
  if (!parsed.success) {
    return res.status(400).json({
      error:
        'Invalid payload. Only minimal { ref, numeric_id, name } records are accepted — strip all other columns before importing.',
    });
  }

  const { mode, delegates } = parsed.data;

  // Validate internal uniqueness (ref & numeric_id)
  const batchRefs = new Map<string, string>();
  const batchNums = new Map<string, string>();
  const collisions: Array<{ ref: string; numeric_id: string; reason: string }> = [];

  for (const row of delegates) {
    if (batchRefs.has(row.ref)) {
      collisions.push({ ref: row.ref, numeric_id: row.numeric_id, reason: 'Duplicate ref in upload' });
    }
    const existingBatchRef = batchNums.get(row.numeric_id);
    if (existingBatchRef && existingBatchRef !== row.ref) {
      collisions.push({
        ref: row.ref,
        numeric_id: row.numeric_id,
        reason: `Numeric ID collides with ${existingBatchRef} in upload`,
      });
    }
    batchRefs.set(row.ref, row.name);
    batchNums.set(row.numeric_id, row.ref);
  }

  // Load ALL existing minimal keys in 1,000-row pages (bypasses PostgREST default 1,000-row cap)
  const existingRows: Array<{ ref: string; numeric_id: string; name: string }> = [];
  const PAGE_SIZE = 1000;
  let offset = 0;

  while (true) {
    const { data: page, error: fetchErr } = await admin
      .from('delegates')
      .select('ref, numeric_id, name')
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (fetchErr) {
      return res.status(500).json({
        error: `Failed to read existing delegates (${fetchErr.code || 'unknown'}).`,
      });
    }

    const batch = (page ?? []) as Array<{ ref: string; numeric_id: string; name: string }>;
    existingRows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
    if (offset >= 50000) break;
  }

  const existingByRef = new Map<string, { numeric_id: string; name: string }>();
  const existingByNum = new Map<string, string>();
  for (const row of existingRows ?? []) {
    existingByRef.set(row.ref as string, {
      numeric_id: row.numeric_id as string,
      name: row.name as string,
    });
    existingByNum.set(row.numeric_id as string, row.ref as string);
  }

  let newCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;

  for (const row of delegates) {
    const dbOwner = existingByNum.get(row.numeric_id);
    if (dbOwner && dbOwner !== row.ref) {
      collisions.push({
        ref: row.ref,
        numeric_id: row.numeric_id,
        reason: `Numeric ID already assigned to ${dbOwner} in database`,
      });
    }
    const existing = existingByRef.get(row.ref);
    if (!existing) {
      newCount += 1;
    } else if (existing.name !== row.name || existing.numeric_id !== row.numeric_id) {
      updatedCount += 1;
    } else {
      unchangedCount += 1;
    }
  }

  if (collisions.length > 0) {
    return res.status(409).json({
      error: 'Collision detected — import blocked to protect ID integrity.',
      collisions: collisions.slice(0, 20),
    });
  }

  if (mode === 'dry_run') {
    return res.status(200).json({
      mode: 'dry_run',
      total_incoming: delegates.length,
      new_count: newCount,
      updated_count: updatedCount,
      unchanged_count: unchangedCount,
      collisions: [],
    });
  }

  const CHUNK_SIZE = 500;
  for (let i = 0; i < delegates.length; i += CHUNK_SIZE) {
    const slice = delegates.slice(i, i + CHUNK_SIZE).map((d) => ({
      ref: d.ref,
      numeric_id: d.numeric_id,
      name: d.name.replace(/\s+/g, ' ').trim(),
    }));
    const { error: upsertErr } = await admin
      .from('delegates')
      .upsert(slice, { onConflict: 'ref', ignoreDuplicates: false });

    if (upsertErr) {
      return res.status(500).json({
        error: `Database upsert failed during import (${upsertErr.code || 'unknown'}).`,
      });
    }
  }

  return res.status(200).json({
    mode: 'commit',
    total_incoming: delegates.length,
    new_count: newCount,
    updated_count: updatedCount,
    unchanged_count: unchangedCount,
    collisions: [],
  });
}
