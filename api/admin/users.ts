import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { requireAdmin, usernameToSyntheticEmail } from '../_lib/supabaseAdmin.js';

const RoleSchema = z.enum(['admin', 'hospitality']);
const ProfileRoleSchema = z.enum(['admin', 'hospitality', 'pending']);

const CreatePasswordUserSchema = z
  .object({
    mode: z.literal('create_password_user'),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]{3,32}$/, 'Username must be 3–32 chars (a-z, 0-9, ., _, -).'),
    displayName: z.string().trim().min(2).max(80),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    role: RoleSchema,
  })
  .strict();

const AddAllowlistSchema = z
  .object({
    mode: z.literal('add_allowlist'),
    email: z.string().trim().toLowerCase().email().max(160),
    displayName: z.string().trim().min(2).max(80),
    role: RoleSchema,
  })
  .strict();

const PostBodySchema = z.discriminatedUnion('mode', [
  CreatePasswordUserSchema,
  AddAllowlistSchema,
]);

const PatchBodySchema = z
  .object({
    id: z.string().uuid(),
    role: ProfileRoleSchema.optional(),
    isActive: z.boolean().optional(),
    displayName: z.string().trim().min(2).max(80).optional(),
    newPassword: z.string().min(8).max(128).optional(),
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
  const ctx = await requireAdmin(req, res);
  if (!ctx) return;
  const { admin, caller } = ctx;

  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const [profilesRes, allowlistRes] = await Promise.all([
      admin
        .from('profiles')
        .select('id, username, display_name, email, auth_provider, role, is_active, created_at, updated_at')
        .order('created_at', { ascending: false }),
      admin
        .from('staff_allowlist')
        .select('email, display_name, role, created_at')
        .order('created_at', { ascending: false }),
    ]);

    if (profilesRes.error || allowlistRes.error) {
      const code = profilesRes.error?.code || allowlistRes.error?.code || 'unknown';
      return res.status(500).json({ error: `Failed to load staff directory (${code}).` });
    }

    return res.status(200).json({
      profiles: profilesRes.data ?? [],
      allowlist: allowlistRes.data ?? [],
    });
  }

  if (req.method === 'POST') {
    const parsed = PostBodySchema.safeParse(parseBody(req.body));
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request.' });
    }

    if (parsed.data.mode === 'add_allowlist') {
      const { email, displayName, role } = parsed.data;
      const { error: allowErr } = await admin.from('staff_allowlist').upsert(
        {
          email,
          display_name: displayName,
          role,
          created_by: caller.id,
        },
        { onConflict: 'email' },
      );

      if (allowErr) {
        return res.status(500).json({ error: 'Failed to save Google allowlist entry.' });
      }

      // If this Google user already signed in as 'pending', promote them immediately.
      const { data: existingProfile } = await admin
        .from('profiles')
        .select('id, auth_provider')
        .eq('email', email)
        .maybeSingle();

      if (existingProfile && existingProfile.auth_provider === 'google') {
        const { error: promoteErr } = await admin
          .from('profiles')
          .update({ role, is_active: true, display_name: displayName })
          .eq('id', existingProfile.id);

        if (promoteErr) {
          return res.status(500).json({
            error: `Allowlist saved, but failed to promote existing user (${promoteErr.code || 'unknown'}).`,
          });
        }
      }

      return res.status(201).json({ status: 'OK', mode: 'add_allowlist' });
    }

    // Create username/password staff account
    const { username, displayName, password, role } = parsed.data;
    const email = usernameToSyntheticEmail(username);

    const { data: existingUsername } = await admin
      .from('profiles')
      .select('id')
      .or(`username.eq.${username},email.eq.${email}`)
      .maybeSingle();

    if (existingUsername) {
      return res.status(409).json({ error: 'That username already exists.' });
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: {
        provider: 'email',
        username,
        created_via: 'admin_api',
      },
      user_metadata: {
        full_name: displayName,
      },
    });

    if (createErr || !created.user) {
      return res.status(400).json({ error: createErr?.message ?? 'Could not create user.' });
    }

    const { error: profileErr } = await admin.from('profiles').upsert(
      {
        id: created.user.id,
        username,
        display_name: displayName,
        email,
        auth_provider: 'password',
        role,
        is_active: true,
        created_by: caller.id,
      },
      { onConflict: 'id' },
    );

    if (profileErr) {
      await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
      return res.status(500).json({
        error: `Failed to provision staff profile (${profileErr.code || 'unknown'}).`,
      });
    }

    return res.status(201).json({
      status: 'OK',
      mode: 'create_password_user',
      user: {
        id: created.user.id,
        username,
        display_name: displayName,
        role,
        is_active: true,
        auth_provider: 'password',
      },
    });
  }

  if (req.method === 'PATCH') {
    const parsed = PatchBodySchema.safeParse(parseBody(req.body));
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update.' });
    }

    const { id, role, isActive, displayName, newPassword } = parsed.data;

    const { data: target, error: targetErr } = await admin
      .from('profiles')
      .select('id, role, is_active, auth_provider')
      .eq('id', id)
      .maybeSingle();

    if (targetErr || !target) {
      return res.status(404).json({ error: 'Staff profile not found.' });
    }

    const nextRole = role ?? (target.role as 'admin' | 'hospitality' | 'pending');
    const nextActive = isActive ?? (target.is_active as boolean);

    // Guard against removing the last active admin
    if (target.role === 'admin' && target.is_active && (nextRole !== 'admin' || !nextActive)) {
      const { count } = await admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'admin')
        .eq('is_active', true);

      if ((count ?? 0) <= 1) {
        return res.status(400).json({ error: 'Cannot disable or demote the last active admin.' });
      }
    }

    const updateFields: Record<string, unknown> = {
      role: nextRole,
      is_active: nextActive,
    };
    if (displayName) {
      updateFields.display_name = displayName;
    }

    const { error: updErr } = await admin.from('profiles').update(updateFields).eq('id', id);
    if (updErr) {
      return res.status(500).json({ error: 'Failed to update staff profile.' });
    }

    if (newPassword) {
      if (target.auth_provider !== 'password') {
        return res.status(400).json({ error: 'Passwords can only be reset for username/password accounts.' });
      }
      const { error: pwdErr } = await admin.auth.admin.updateUserById(id, {
        password: newPassword,
      });
      if (pwdErr) {
        return res.status(500).json({ error: 'Profile updated, but password reset failed.' });
      }
    }

    // Best-effort global signout when deactivating or rotating password
    if (!nextActive || newPassword) {
      await admin.auth.admin.signOut(id, 'global').catch(() => undefined);
    }

    return res.status(200).json({ status: 'OK' });
  }

  if (req.method === 'DELETE') {
    const emailParam = Array.isArray(req.query.email) ? req.query.email[0] : req.query.email;
    const email = (emailParam ?? '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email query parameter required.' });
    }
    const { error } = await admin.from('staff_allowlist').delete().eq('email', email);
    if (error) {
      return res.status(500).json({ error: 'Failed to remove allowlist entry.' });
    }
    return res.status(200).json({ status: 'OK' });
  }

  res.setHeader('Allow', 'GET, POST, PATCH, DELETE');
  return res.status(405).json({ error: 'Method not allowed.' });
}
