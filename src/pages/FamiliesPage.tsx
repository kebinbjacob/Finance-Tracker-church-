import React, { useEffect, useState } from 'react';
import {
  Search,
  Plus,
  Users,
  Phone,
  Home,
  X,
  UserPlus,
  Eye,
  CheckCircle2,
  AlertCircle,
  Printer,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { printChurchReceipt } from '../lib/printReceipt';

interface Family {
  id: string;
  family_code: string;
  family_name: string;
  head_name: string;
  contact_number: string;
  address: string | null;
  house_name: string | null;
  email: string | null;
  registration_date: string;
  status: 'active' | 'inactive';
  member_count: number;
}

interface Member {
  id: string;
  member_name: string;
  relationship: string;
  date_of_birth: string | null;
  contact_details: string | null;
  status: 'active' | 'inactive';
}

interface FamilyDetail {
  family: Family;
  members: Member[];
  financialProfile: {
    totalTitheContributions: string;
    recentTithePayments: Array<{
      id: string;
      receipt_number: string;
      payment_date: string;
      total_amount: string;
      payment_method: string;
      status: string;
    }>;
  } | null;
}

export function FamiliesPage() {
  const [families, setFamilies] = useState<Family[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [error, setError] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    family_name: '',
    head_name: '',
    contact_number: '',
    house_name: '',
    address: '',
    email: '',
    status: 'active' as 'active' | 'inactive',
  });
  const [creating, setCreating] = useState(false);

  const [selectedFamily, setSelectedFamily] = useState<FamilyDetail | null>(null);
  const [editingFamily, setEditingFamily] = useState(false);
  const [editForm, setEditForm] = useState({
    family_name: '',
    head_name: '',
    contact_number: '',
    house_name: '',
    address: '',
    email: '',
    status: 'active' as 'active' | 'inactive',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [memberForm, setMemberForm] = useState({
    member_name: '',
    relationship: 'Spouse',
    date_of_birth: '',
    contact_details: '',
  });
  const [addingMember, setAddingMember] = useState(false);

  async function loadFamilies() {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await apiFetch<{ families: Family[] }>(`/families?${params.toString()}`);
      setFamilies(res.families);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load families');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFamilies();
    }, 200);
    return () => clearTimeout(timer);
  }, [search, statusFilter]);

  async function handleCreateFamily(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      await apiFetch('/families', {
        method: 'POST',
        body: JSON.stringify({
          ...createForm,
          members: [
            {
              member_name: createForm.head_name,
              relationship: 'Head',
              contact_details: createForm.contact_number,
              status: 'active',
            },
          ],
        }),
      });
      setShowCreateModal(false);
      setCreateForm({
        family_name: '',
        head_name: '',
        contact_number: '',
        house_name: '',
        address: '',
        email: '',
        status: 'active',
      });
      loadFamilies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create family');
    } finally {
      setCreating(false);
    }
  }

  async function openFamilyDetail(id: string) {
    try {
      const detail = await apiFetch<FamilyDetail>(`/families/${id}`);
      setSelectedFamily(detail);
      setEditingFamily(false);
      setEditForm({
        family_name: detail.family.family_name,
        head_name: detail.family.head_name,
        contact_number: detail.family.contact_number,
        house_name: detail.family.house_name || '',
        address: detail.family.address || '',
        email: detail.family.email || '',
        status: detail.family.status,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load family details');
    }
  }

  async function handleUpdateFamily(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFamily) return;
    setSavingEdit(true);
    try {
      await apiFetch(`/families/${selectedFamily.family.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...editForm,
          house_name: editForm.house_name || null,
          address: editForm.address || null,
          email: editForm.email || null,
        }),
      });
      setEditingFamily(false);
      await openFamilyDetail(selectedFamily.family.id);
      loadFamilies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update family');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFamily) return;
    setAddingMember(true);
    try {
      await apiFetch(`/families/${selectedFamily.family.id}/members`, {
        method: 'POST',
        body: JSON.stringify({
          ...memberForm,
          date_of_birth: memberForm.date_of_birth || null,
          contact_details: memberForm.contact_details || null,
          status: 'active',
        }),
      });
      setMemberForm({ member_name: '', relationship: 'Spouse', date_of_birth: '', contact_details: '' });
      await openFamilyDetail(selectedFamily.family.id);
      loadFamilies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setAddingMember(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Families & Members</h2>
          <p className="text-sm text-slate-500">Manage registered church families, members, and contribution profiles.</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg transition-colors"
        >
          <Plus className="h-4 w-4" />
          Register Family
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Family ID, family name, head, or member name..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Family ID</th>
                <th className="py-3 px-4">Family Name</th>
                <th className="py-3 px-4">Head</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Members</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Loading families...
                  </td>
                </tr>
              ) : families.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No families found.
                  </td>
                </tr>
              ) : (
                families.map((fam) => (
                  <tr key={fam.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-indigo-700">{fam.family_code}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div>{fam.family_name}</div>
                      {fam.house_name && (
                        <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <Home className="h-3 w-3" />
                          {fam.house_name}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{fam.head_name}</td>
                    <td className="py-3 px-4 text-slate-600">
                      <div className="flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {fam.contact_number}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                        <Users className="h-3 w-3" />
                        {fam.member_count}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                          fam.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {fam.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => openFamilyDetail(fam.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 rounded-lg"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View Profile
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Family Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Register New Family</h3>
              <button onClick={() => setShowCreateModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateFamily} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Family Name *</label>
                  <input
                    required
                    value={createForm.family_name}
                    onChange={(e) => setCreateForm({ ...createForm, family_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Family Head Name *</label>
                  <input
                    required
                    value={createForm.head_name}
                    onChange={(e) => setCreateForm({ ...createForm, head_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Contact Number *</label>
                  <input
                    required
                    value={createForm.contact_number}
                    onChange={(e) => setCreateForm({ ...createForm, contact_number: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">House Name</label>
                  <input
                    value={createForm.house_name}
                    onChange={(e) => setCreateForm({ ...createForm, house_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email (optional)</label>
                <input
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                <textarea
                  rows={2}
                  value={createForm.address}
                  onChange={(e) => setCreateForm({ ...createForm, address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg disabled:opacity-50"
                >
                  {creating ? 'Saving...' : 'Register Family'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Family Detail Modal */}
      {selectedFamily && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <span className="text-xs font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                  {selectedFamily.family.family_code}
                </span>
                <h3 className="text-xl font-bold text-slate-900 mt-1">{selectedFamily.family.family_name}</h3>
                <p className="text-sm text-slate-500">
                  Head: {selectedFamily.family.head_name} • {selectedFamily.family.contact_number}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setEditingFamily(!editingFamily)}
                  className="px-3 py-1 text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg"
                >
                  {editingFamily ? 'Cancel Edit' : 'Edit Family'}
                </button>
                <button onClick={() => setSelectedFamily(null)} className="p-1 text-slate-400 hover:text-slate-600">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {editingFamily ? (
              <form onSubmit={handleUpdateFamily} className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Family Name *</label>
                    <input required value={editForm.family_name} onChange={(e) => setEditForm({ ...editForm, family_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm bg-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Head Name *</label>
                    <input required value={editForm.head_name} onChange={(e) => setEditForm({ ...editForm, head_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm bg-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Contact *</label>
                    <input required value={editForm.contact_number} onChange={(e) => setEditForm({ ...editForm, contact_number: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm bg-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">House Name</label>
                    <input value={editForm.house_name} onChange={(e) => setEditForm({ ...editForm, house_name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm bg-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                    <input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm bg-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                    <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value as 'active' | 'inactive' })} className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm bg-white">
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                  <input value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} className="w-full px-3 py-1.5 border border-slate-300 rounded text-sm bg-white" />
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={savingEdit} className="px-4 py-1.5 bg-indigo-900 text-white text-sm font-medium rounded-lg hover:bg-indigo-800 disabled:opacity-50">
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div><span className="text-slate-500">House:</span> <span className="font-medium text-slate-800">{selectedFamily.family.house_name || '—'}</span></div>
                <div><span className="text-slate-500">Email:</span> <span className="font-medium text-slate-800">{selectedFamily.family.email || '—'}</span></div>
                <div><span className="text-slate-500">Status:</span> <span className="font-medium capitalize text-slate-800">{selectedFamily.family.status}</span></div>
                <div className="col-span-2 sm:col-span-3"><span className="text-slate-500">Address:</span> <span className="font-medium text-slate-800">{selectedFamily.family.address || '—'}</span></div>
              </div>
            )}

            {/* Members Section */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-800">Family Members ({selectedFamily.members.length})</h4>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {selectedFamily.members.map((m) => (
                  <div key={m.id} className="p-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-slate-900">{m.member_name}</p>
                      <p className="text-xs text-slate-500">
                        {m.relationship}
                        {m.date_of_birth ? ` • DOB: ${m.date_of_birth.slice(0, 10)}` : ''}
                      </p>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      {m.status}
                    </span>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddMember} className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2">
                <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                  <UserPlus className="h-3.5 w-3.5" /> Add Member
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    placeholder="Member Name"
                    value={memberForm.member_name}
                    onChange={(e) => setMemberForm({ ...memberForm, member_name: e.target.value })}
                    className="px-2.5 py-1.5 border border-slate-300 rounded text-sm bg-white"
                  />
                  <input
                    required
                    placeholder="Relationship (e.g. Son)"
                    value={memberForm.relationship}
                    onChange={(e) => setMemberForm({ ...memberForm, relationship: e.target.value })}
                    className="px-2.5 py-1.5 border border-slate-300 rounded text-sm bg-white"
                  />
                  <button
                    type="submit"
                    disabled={addingMember}
                    className="px-3 py-1.5 bg-indigo-900 text-white text-sm font-medium rounded hover:bg-indigo-800 disabled:opacity-50"
                  >
                    {addingMember ? 'Adding...' : 'Add'}
                  </button>
                </div>
              </form>
            </div>

            {/* Financial Profile */}
            {selectedFamily.financialProfile && (
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-800">Financial Contribution Profile</h4>
                  <span className="text-sm font-bold text-emerald-700 flex items-center gap-1">
                    <CheckCircle2 className="h-4 w-4" />
                    Total Tithe: {selectedFamily.financialProfile.totalTitheContributions}
                  </span>
                </div>
                {selectedFamily.financialProfile.recentTithePayments.length === 0 ? (
                  <p className="text-xs text-slate-500">No tithe payments recorded yet for this family.</p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
                    {selectedFamily.financialProfile.recentTithePayments.map((p) => (
                      <div key={p.id} className="p-2.5 flex items-center justify-between gap-2">
                        <span>
                          {p.receipt_number} • {p.payment_date.slice(0, 10)} ({p.payment_method})
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-slate-900">{p.total_amount}</span>
                          <button
                            type="button"
                            onClick={() =>
                              printChurchReceipt({
                                receiptNumber: p.receipt_number,
                                date: p.payment_date.slice(0, 10),
                                familyName: selectedFamily.family.family_name,
                                amount: Number(p.total_amount).toFixed(2),
                                paymentMethod: p.payment_method,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded"
                          >
                            <Printer className="h-3 w-3" />
                            PDF
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
