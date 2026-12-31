import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import {
  addGoogleAllowlist,
  createPasswordStaff,
  fetchStaffDirectory,
  removeGoogleAllowlist,
  updateStaffProfile,
} from '../../services/adminApi';
import type { AllowlistEntry, AppRole, StaffProfile } from '../../types/domain';

interface StaffManagerTabProps {
  currentUserId: string;
}

export function StaffManagerTab({ currentUserId }: StaffManagerTabProps) {
  const [profiles, setProfiles] = useState<StaffProfile[]>([]);
  const [allowlist, setAllowlist] = useState<AllowlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create username/password form
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [newRole, setNewRole] = useState<'hospitality' | 'admin'>('hospitality');
  const [creatingUser, setCreatingUser] = useState(false);

  // Google allowlist form
  const [allowEmail, setAllowEmail] = useState('');
  const [allowName, setAllowName] = useState('');
  const [allowRole, setAllowRole] = useState<'hospitality' | 'admin'>('hospitality');
  const [addingAllow, setAddingAllow] = useState(false);

  // Inline password reset
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchStaffDirectory();
      setProfiles(data.profiles);
      setAllowlist(data.allowlist);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load staff directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    setError(null);
    setNotice(null);
    try {
      await createPasswordStaff({
        username: username.trim().toLowerCase(),
        displayName: displayName.trim(),
        password,
        role: newRole,
      });
      setNotice(`Created login "@${username.trim().toLowerCase()}" (${newRole}).`);
      setUsername('');
      setDisplayName('');
      setPassword('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create staff user.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleAddAllowlist = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingAllow(true);
    setError(null);
    setNotice(null);
    try {
      await addGoogleAllowlist({
        email: allowEmail.trim().toLowerCase(),
        displayName: allowName.trim(),
        role: allowRole,
      });
      setNotice(`Pre-approved Google email "${allowEmail.trim().toLowerCase()}" (${allowRole}).`);
      setAllowEmail('');
      setAllowName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update Google allowlist.');
    } finally {
      setAddingAllow(false);
    }
  };

  const handleRoleChange = async (prof: StaffProfile, role: AppRole) => {
    setSavingId(prof.id);
    setError(null);
    setNotice(null);
    try {
      await updateStaffProfile({
        id: prof.id,
        role,
        isActive: role === 'pending' ? false : prof.is_active,
      });
      setNotice(`Updated role for ${prof.display_name} to ${role}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    } finally {
      setSavingId(null);
    }
  };

  const handleActiveToggle = async (prof: StaffProfile) => {
    setSavingId(prof.id);
    setError(null);
    setNotice(null);
    try {
      await updateStaffProfile({ id: prof.id, isActive: !prof.is_active });
      setNotice(
        `${prof.display_name} ${!prof.is_active ? 'activated' : 'disabled (signed out)'}.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setSavingId(null);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetId || resetPassword.length < 8) return;
    setSavingId(resetId);
    setError(null);
    setNotice(null);
    try {
      await updateStaffProfile({ id: resetId, newPassword: resetPassword });
      setNotice('Password reset and active sessions revoked.');
      setResetId(null);
      setResetPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setSavingId(null);
    }
  };

  const handleRemoveAllow = async (email: string) => {
    setError(null);
    setNotice(null);
    try {
      await removeGoogleAllowlist(email);
      setAllowlist((prev) => prev.filter((item) => item.email !== email));
      setNotice(`Removed ${email} from Google allowlist.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove allowlist entry.');
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-staff-tab">
      {error && (
        <div role="alert" className="border border-rust/60 bg-rust/15 px-4 py-3 text-sm text-paper">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="border border-success/60 bg-success/15 px-4 py-3 text-sm text-paper">
          {notice}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={handleCreateUser} className="min-w-0 space-y-4 border border-charcoal bg-surface p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 shrink-0 text-gold" />
            <h3 className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
              Create Username / Password Account
            </h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block font-mono text-[11px] tracking-[0.08em] text-dim uppercase">
                Username
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="desk_north"
                pattern="[a-zA-Z0-9._-]{3,32}"
                className="mt-1 min-h-11 w-full border border-edge bg-inset px-3 font-mono text-base text-paper placeholder:text-ephemeral focus:border-gold focus:outline-none sm:min-h-10 sm:text-xs"
              />
            </div>
            <div className="min-w-0">
              <label className="block font-mono text-[11px] tracking-[0.08em] text-dim uppercase">
                Display Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="North Gate Desk"
                className="mt-1 min-h-11 w-full border border-edge bg-inset px-3 text-base text-paper placeholder:text-ephemeral focus:border-gold focus:outline-none sm:min-h-10 sm:text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block font-mono text-[11px] tracking-[0.08em] text-dim uppercase">
                Password (8+ chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 min-h-11 w-full border border-edge bg-inset px-3 font-mono text-base text-paper focus:border-gold focus:outline-none sm:min-h-10 sm:text-xs"
              />
            </div>
            <div className="min-w-0">
              <label className="block font-mono text-[11px] tracking-[0.08em] text-dim uppercase">
                Role
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'hospitality' | 'admin')}
                className="mt-1 min-h-11 w-full border border-edge bg-inset px-2.5 font-mono text-base text-paper focus:border-gold focus:outline-none sm:min-h-10 sm:text-xs"
              >
                <option value="hospitality">Hospitality</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={creatingUser}
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 bg-rust px-4 font-mono text-[11px] font-medium tracking-[0.12em] text-paper uppercase hover:bg-rust-press disabled:opacity-50 sm:min-h-10 sm:w-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            {creatingUser ? 'Creating…' : 'Create Account'}
          </button>
        </form>

        <form onSubmit={handleAddAllowlist} className="min-w-0 space-y-4 border border-charcoal bg-surface p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 shrink-0 text-gold" />
            <h3 className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
              Pre-Approve Google Email
            </h3>
          </div>
          <p className="text-xs text-dim">
            Users who sign in with Google default to <span className="font-mono text-chalk">pending</span> unless pre-approved here or activated below.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <label className="block font-mono text-[11px] tracking-[0.08em] text-dim uppercase">
                Google Email
              </label>
              <input
                type="email"
                required
                value={allowEmail}
                onChange={(e) => setAllowEmail(e.target.value)}
                placeholder="volunteer@example.com"
                className="mt-1 min-h-11 w-full border border-edge bg-inset px-3 font-mono text-base text-paper placeholder:text-ephemeral focus:border-gold focus:outline-none sm:min-h-10 sm:text-xs"
              />
            </div>
            <div className="min-w-0">
              <label className="block font-mono text-[11px] tracking-[0.08em] text-dim uppercase">
                Display Name
              </label>
              <input
                type="text"
                required
                value={allowName}
                onChange={(e) => setAllowName(e.target.value)}
                placeholder="Volunteer Name"
                className="mt-1 min-h-11 w-full border border-edge bg-inset px-3 text-base text-paper placeholder:text-ephemeral focus:border-gold focus:outline-none sm:min-h-10 sm:text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block font-mono text-[11px] tracking-[0.08em] text-dim uppercase">
                Role
              </label>
              <select
                value={allowRole}
                onChange={(e) => setAllowRole(e.target.value as 'hospitality' | 'admin')}
                className="mt-1 min-h-11 w-full border border-edge bg-inset px-2.5 font-mono text-base text-paper focus:border-gold focus:outline-none sm:min-h-10 sm:text-xs"
              >
                <option value="hospitality">Hospitality</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={addingAllow}
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 border border-gold bg-inset px-4 font-mono text-[11px] font-medium tracking-[0.12em] text-gold uppercase hover:bg-gold hover:text-abyssal disabled:opacity-50 sm:min-h-10 sm:w-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            {addingAllow ? 'Saving…' : 'Add to Allowlist'}
          </button>
        </form>
      </div>

      {resetId && (
        <form
          onSubmit={handlePasswordReset}
          className="flex flex-col gap-3 border border-gold/60 bg-inset p-4 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <div className="min-w-0 flex-1 sm:min-w-[220px]">
            <label className="block font-mono text-[11px] tracking-[0.1em] text-gold uppercase">
              Set New Password (minimum 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              className="mt-1 min-h-11 w-full border border-edge bg-surface px-3 font-mono text-base text-paper focus:border-gold focus:outline-none sm:min-h-10 sm:text-xs"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={savingId === resetId || resetPassword.length < 8}
              className="min-h-11 flex-1 cursor-pointer bg-rust px-4 font-mono text-[11px] tracking-[0.1em] text-paper uppercase hover:bg-rust-press disabled:opacity-45 sm:min-h-10 sm:flex-none"
            >
              Save Password
            </button>
            <button
              type="button"
              onClick={() => {
                setResetId(null);
                setResetPassword('');
              }}
              className="min-h-11 flex-1 cursor-pointer border border-edge bg-surface px-4 font-mono text-[11px] tracking-[0.1em] text-chalk uppercase sm:min-h-10 sm:flex-none"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <section className="border border-charcoal bg-surface">
        <div className="flex items-center justify-between border-b border-charcoal px-4 py-3">
          <h3 className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
            Staff Profiles ({profiles.length})
          </h3>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 border border-edge bg-inset px-2.5 font-mono text-[10px] tracking-[0.1em] text-chalk uppercase hover:border-gold"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Mobile stacked staff cards */}
        <div className="divide-y divide-charcoal md:hidden">
          {profiles.map((p) => {
            const isSelf = p.id === currentUserId;
            return (
              <div key={p.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-paper break-words">
                      {p.display_name}
                      {isSelf && (
                        <span className="ml-2 font-mono text-[10px] text-gold uppercase">(you)</span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] break-all text-ephemeral">
                      {p.username ? `@${p.username}` : p.email} · {p.auth_provider}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 border px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] uppercase ${
                      p.is_active
                        ? 'border-success/50 text-success-bright'
                        : 'border-rust/70 text-rust-text'
                    }`}
                  >
                    {p.is_active ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={p.role}
                    disabled={savingId === p.id || isSelf}
                    onChange={(e) => void handleRoleChange(p, e.target.value as AppRole)}
                    className="min-h-11 flex-1 border border-edge bg-inset px-2.5 font-mono text-base text-paper uppercase disabled:opacity-45 sm:text-xs"
                  >
                    <option value="admin">Admin</option>
                    <option value="hospitality">Hospitality</option>
                    <option value="pending">Pending</option>
                  </select>
                  {p.auth_provider === 'password' && (
                    <button
                      type="button"
                      onClick={() => {
                        setResetId(p.id);
                        setResetPassword('');
                      }}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1 border border-edge bg-inset px-3 font-mono text-[10px] tracking-[0.08em] text-chalk uppercase hover:border-gold"
                    >
                      <KeyRound className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={savingId === p.id || isSelf}
                    onClick={() => void handleActiveToggle(p)}
                    className="min-h-11 cursor-pointer border border-edge bg-inset px-3 font-mono text-[10px] tracking-[0.08em] text-chalk uppercase hover:border-gold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {p.is_active ? 'Disable' : 'Activate'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal bg-inset font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Auth</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal">
              {profiles.map((p) => {
                const isSelf = p.id === currentUserId;
                return (
                  <tr key={p.id} className="hover:bg-inset/60">
                    <td className="px-4 py-3">
                      <div className="font-medium text-paper">
                        {p.display_name}
                        {isSelf && (
                          <span className="ml-2 font-mono text-[10px] text-gold uppercase">
                            (you)
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-ephemeral">
                        {p.username ? `@${p.username}` : p.email}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-dim uppercase">
                      {p.auth_provider}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={p.role}
                        disabled={savingId === p.id || isSelf}
                        onChange={(e) => void handleRoleChange(p, e.target.value as AppRole)}
                        className="min-h-8 border border-edge bg-inset px-2 font-mono text-[11px] text-paper uppercase disabled:opacity-45"
                      >
                        <option value="admin">Admin</option>
                        <option value="hospitality">Hospitality</option>
                        <option value="pending">Pending</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block border px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] uppercase ${
                          p.is_active
                            ? 'border-success/50 text-success-bright'
                            : 'border-rust/70 text-rust-text'
                        }`}
                      >
                        {p.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      {p.auth_provider === 'password' && (
                        <button
                          type="button"
                          onClick={() => {
                            setResetId(p.id);
                            setResetPassword('');
                          }}
                          className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-edge bg-inset px-2.5 font-mono text-[10px] tracking-[0.08em] text-chalk uppercase hover:border-gold"
                        >
                          <KeyRound className="h-3 w-3" />
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingId === p.id || isSelf}
                        onClick={() => void handleActiveToggle(p)}
                        className="min-h-8 cursor-pointer border border-edge bg-inset px-2.5 font-mono text-[10px] tracking-[0.08em] text-chalk uppercase hover:border-gold disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {p.is_active ? 'Disable' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border border-charcoal bg-surface">
        <div className="border-b border-charcoal px-4 py-3">
          <h3 className="font-mono text-[11px] tracking-[0.14em] text-gold uppercase">
            Google OAuth Allowlist ({allowlist.length})
          </h3>
        </div>
        {/* Mobile stacked allowlist cards */}
        <div className="divide-y divide-charcoal md:hidden">
          {allowlist.length === 0 ? (
            <p className="px-4 py-6 text-center font-mono text-xs text-ephemeral uppercase">
              Allowlist is empty.
            </p>
          ) : (
            allowlist.map((item) => (
              <div key={item.email} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="font-mono text-xs break-all text-paper">{item.email}</div>
                  <div className="mt-0.5 text-xs text-dim">
                    {item.display_name} ·{' '}
                    <span className="font-mono text-[10px] text-gold uppercase">{item.role}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveAllow(item.email)}
                  className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 border border-edge bg-inset px-3 font-mono text-[10px] tracking-[0.08em] text-rust-text uppercase hover:border-rust"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal bg-inset font-mono text-[11px] tracking-[0.1em] text-dim uppercase">
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 text-right font-medium">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal">
              {allowlist.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center font-mono text-xs text-ephemeral uppercase">
                    Allowlist is empty.
                  </td>
                </tr>
              ) : (
                allowlist.map((item) => (
                  <tr key={item.email}>
                    <td className="px-4 py-3 font-mono text-xs text-paper">{item.email}</td>
                    <td className="px-4 py-3 text-chalk">{item.display_name}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-gold uppercase">
                      {item.role}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleRemoveAllow(item.email)}
                        className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-edge bg-inset px-2.5 font-mono text-[10px] tracking-[0.08em] text-rust-text uppercase hover:border-rust"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
