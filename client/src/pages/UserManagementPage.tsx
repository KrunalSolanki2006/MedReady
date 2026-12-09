import { useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import {
  INVITABLE_ROLES,
  ROLE_LABELS,
  UserRoleSchema,
  UserStatusSchema,
  type UserRole,
} from '@medrelay/shared';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchInput } from '../components/ui/SearchInput';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../features/auth/AuthContext';
import { useFacilities, useUpdateUser, useUsers } from '../hooks/useMedRelayQueries';
import { apiFetch } from '../lib/apiClient';

export function UserManagementPage() {
  const { principal, can } = useAuth();
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<string>('VIEWER');

  const usersQuery = useUsers();
  const facilitiesQuery = useFacilities({ limit: 50 });
  const updateUserMutation = useUpdateUser();

  if (!can('user:manage')) {
    return (
      <EmptyState
        title="Administrator access required"
        description="Your current role does not have permission to manage organisation users."
      />
    );
  }

  if (usersQuery.isLoading) return <TableSkeleton rows={5} cols={5} />;
  if (usersQuery.error) {
    return (
      <ErrorState
        message={
          usersQuery.error instanceof Error ? usersQuery.error.message : 'Failed to load users'
        }
        onRetry={() => void usersQuery.refetch()}
      />
    );
  }

  const users = (usersQuery.data ?? []).filter((u) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    const matchesRole = !roleFilter || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/auth/invitations', {
        method: 'POST',
        body: JSON.stringify({
          fullName: inviteName.trim(),
          email: inviteEmail.trim(),
          role: inviteRole,
          facilityIds: facilitiesQuery.data?.items.map((f) => f._id) ?? [],
        }),
      });
      setInviteOpen(false);
      setInviteName('');
      setInviteEmail('');
      void usersQuery.refetch();
      pushToast({ title: 'Invitation created & sent', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Invitation failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  };

  return (
    <div className="max-w-7xl space-y-6">
      <PageHeader
        title="User Management"
        subtitle="Manage organisation staff, role-based permissions, facility access, and invitations."
        actions={
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-600"
          >
            <UserPlus className="h-4 w-4" /> Invite User
          </button>
        }
      />

      <div className="bg-surface border border-border rounded-lg p-4 shadow-sm flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search name or email…"
          className="flex-1 min-w-[220px]"
        />
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter by role"
          className="text-xs border border-border rounded-md px-2.5 py-2 bg-canvas"
        >
          <option value="">All Roles</option>
          {UserRoleSchema.options.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-surface border border-border rounded-lg overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-subtle/60 border-b border-border text-navy-700">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Facilities</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Last Login</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => {
                const isSelf = u._id === principal?.userId;
                return (
                  <tr key={u._id} className="hover:bg-subtle/30">
                    <td className="px-4 py-3">
                      <div className="font-medium text-navy-950">{u.fullName}</div>
                      <div className="text-[11px] text-navy-600">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={isSelf || u.role === 'SUPER_ADMIN'}
                        value={u.role}
                        onChange={(e) =>
                          updateUserMutation.mutate({ id: u._id, body: { role: e.target.value } })
                        }
                        aria-label={`Role for ${u.fullName}`}
                        className="text-xs border border-border rounded px-2 py-1 bg-canvas disabled:opacity-60"
                      >
                        {UserRoleSchema.options.map((r) => (
                          <option
                            key={r}
                            value={r}
                            disabled={r === 'SUPER_ADMIN' && principal?.role !== 'SUPER_ADMIN'}
                          >
                            {ROLE_LABELS[r as UserRole]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-navy-700">
                      {u.facilityIds.length} assigned
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          label={u.status}
                          tone={u.status === 'ACTIVE' ? 'healthy' : 'critical'}
                        />
                        {!isSelf && u.role !== 'SUPER_ADMIN' && (
                          <select
                            value={u.status}
                            onChange={(e) =>
                              updateUserMutation.mutate({
                                id: u._id,
                                body: { status: e.target.value },
                              })
                            }
                            aria-label={`Status for ${u.fullName}`}
                            className="text-[11px] border border-border rounded px-1.5 py-0.5 bg-canvas"
                          >
                            {UserStatusSchema.options.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-navy-600">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface border border-border rounded-lg shadow-lg max-w-md w-full p-5 space-y-4">
            <h2 className="text-sm font-semibold text-navy-950">Invite New User</h2>
            <form onSubmit={handleInvite} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Full Name</label>
                <input
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full px-3 py-1.5 border border-border rounded bg-canvas"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-1.5 border border-border rounded bg-canvas"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full px-3 py-1.5 border border-border rounded bg-canvas"
                >
                  {INVITABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="px-3 py-1.5 border border-border rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-teal-700 text-white rounded hover:bg-teal-600"
                >
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
