import React, { useEffect, useState } from 'react';
import { Plus, Shield, X, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  role_id: string;
  role_name: string;
  is_active: boolean;
}

interface RoleRow {
  id: string;
  name: string;
  description: string | null;
  permission_ids: string[];
}

interface PermissionRow {
  id: string;
  code: string;
  module: string;
  description: string | null;
}

export function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RoleRow | null>(null);
  const [form, setForm] = useState({ full_name: '', email: '', password: '', role_id: '' });

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<{ users: UserRow[]; roles: RoleRow[]; permissions: PermissionRow[] }>('/users');
      setUsers(res.users);
      setRoles(res.roles);
      setPermissions(res.permissions);
      if (res.roles.length && !form.role_id) {
        setForm((f) => ({ ...f, role_id: res.roles[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/users', { method: 'POST', body: JSON.stringify(form) });
      setShowAdd(false);
      setForm({ full_name: '', email: '', password: '', role_id: roles[0]?.id || '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add user');
    }
  }

  async function handleRoleChange(userId: string, role_id: string) {
    try {
      await apiFetch(`/users/${userId}`, { method: 'PUT', body: JSON.stringify({ role_id }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role');
    }
  }

  async function handleToggleActive(u: UserRow) {
    try {
      await apiFetch(`/users/${u.id}`, { method: 'PUT', body: JSON.stringify({ is_active: !u.is_active }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  }

  async function handleSavePermissions() {
    if (!selectedRole) return;
    try {
      await apiFetch(`/users/roles/${selectedRole.id}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permission_ids: selectedRole.permission_ids }),
      });
      setSelectedRole(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save permissions');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">User & Role Management</h2>
          <p className="text-sm text-slate-500">Manage church staff accounts, roles, and module permissions.</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="h-4 w-4" />
          Add Staff User
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Assigned Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-500">Loading...</td></tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">{u.full_name}</td>
                    <td className="py-3 px-4 text-slate-600">{u.email}</td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role_id}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="px-2.5 py-1 border border-slate-300 rounded text-xs bg-white font-medium text-indigo-800"
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        u.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {u.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleToggleActive(u)}
                        className="text-xs font-medium text-indigo-700 hover:underline"
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Roles & Permissions */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
          <Shield className="h-4 w-4 text-indigo-600" />
          Roles & Permissions
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {roles.map((r) => (
            <div key={r.id} className="p-3.5 rounded-lg border border-slate-200 flex items-center justify-between">
              <div>
                <p className="font-semibold text-sm text-slate-900">{r.name}</p>
                <p className="text-xs text-slate-500">{r.permission_ids.length} permissions</p>
              </div>
              <button
                onClick={() => setSelectedRole({ ...r })}
                className="px-2.5 py-1 text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded"
              >
                Configure
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Add User Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Add Staff User</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleAddUser} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
                <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email *</label>
                <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password *</label>
                <input type="password" minLength={6} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 6 characters" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
                <select required value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg">Add User</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role Permissions Modal */}
      {selectedRole && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">{selectedRole.name} — Permissions</h3>
              <button onClick={() => setSelectedRole(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-2">
              {permissions.map((p) => {
                const checked = selectedRole.permission_ids.includes(p.id);
                return (
                  <label key={p.id} className="flex items-center justify-between p-2 rounded border border-slate-200 text-sm cursor-pointer hover:bg-slate-50">
                    <div>
                      <span className="font-medium text-slate-800">{p.module}</span>
                      <span className="text-xs text-slate-500 ml-2 font-mono">{p.code}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...selectedRole.permission_ids, p.id]
                          : selectedRole.permission_ids.filter((id) => id !== p.id);
                        setSelectedRole({ ...selectedRole, permission_ids: next });
                      }}
                    />
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setSelectedRole(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
              <button onClick={handleSavePermissions} className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg">Save Permissions</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
