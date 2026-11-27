import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { getDepartments } from '../../services/department';
import { getTeams, createTeam, updateTeam, deleteOrDeactivateTeam } from '../../services/team';

const TeamsPage = () => {
  const [teams, setTeams] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState('');
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    department_id: '',
    description: '',
    is_active: true,
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [deptData, teamData] = await Promise.all([
        getDepartments(),
        getTeams(selectedDept || null, true),
      ]);
      setDepartments(Array.isArray(deptData) ? deptData : []);
      setTeams(Array.isArray(teamData) ? teamData : []);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to load teams');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDept]);

  const openCreate = () => {
    const salesDept = departments.find((d) => d.code === 'SALES' || d.name.toLowerCase().includes('sales'));
    setEditingTeam(null);
    setForm({
      name: '',
      department_id: selectedDept || salesDept?.id || departments[0]?.id || '',
      description: '',
      is_active: true,
    });
    setIsModalOpen(true);
  };

  const openEdit = (team) => {
    setEditingTeam(team);
    setForm({
      name: team.name,
      department_id: team.department_id,
      description: team.description || '',
      is_active: Boolean(team.is_active),
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.department_id) {
      toast.error('Please enter a team/course name and select a department');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(),
        department_id: parseInt(form.department_id, 10),
        description: form.description.trim() || null,
        is_active: Boolean(form.is_active),
      };
      if (editingTeam) {
        await updateTeam(editingTeam.id, payload);
        toast.success('Team updated');
      } else {
        await createTeam(payload);
        toast.success('Team created');
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to save team');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (team) => {
    try {
      await updateTeam(team.id, { is_active: !team.is_active });
      toast.success(
        team.is_active
          ? `"${team.name}" deactivated (historical tickets remain preserved)`
          : `"${team.name}" activated`
      );
      await loadData();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to update status');
    }
  };

  const handleRemove = async (team) => {
    try {
      const res = await deleteOrDeactivateTeam(team.id);
      toast.info(res?.message || 'Team updated');
      await loadData();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to remove team');
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Department Teams &amp; Course Groups</h1>
          <p className="text-sm text-gray-500 mt-1">
            Add sub-teams (e.g. Sales → GenAI, Data Science) so ticket notifications route only to the matching team. Deactivate old courses anytime without losing historical ticket data.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          + Add Team / Course
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-4">
        <label className="text-sm font-medium text-gray-700">Filter by Department:</label>
        <select
          value={selectedDept}
          onChange={(e) => setSelectedDept(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
          </div>
        ) : teams.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            No sub-teams found for this view. Click <strong>+ Add Team / Course</strong> to create one.
          </div>
        ) : (
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Team / Course</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Department</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Members</th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {teams.map((t) => (
                <tr key={t.id} className={!t.is_active ? 'bg-gray-50 opacity-75' : ''}>
                  <td className="px-6 py-4">
                    <div className="text-sm font-semibold text-gray-900">{t.name}</div>
                    {t.description && <div className="text-xs text-gray-500">{t.description}</div>}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-700">{t.department_name || '—'}</td>
                  <td className="px-6 py-4 text-sm text-gray-700">{t.employee_count}</td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        t.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      {t.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right space-x-3 text-xs font-medium">
                    <button onClick={() => openEdit(t)} className="text-indigo-600 hover:text-indigo-900">
                      Edit
                    </button>
                    <button
                      onClick={() => handleToggleActive(t)}
                      className={t.is_active ? 'text-amber-600 hover:text-amber-900' : 'text-green-600 hover:text-green-900'}
                    >
                      {t.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                    {t.employee_count === 0 && (
                      <button onClick={() => handleRemove(t)} className="text-red-600 hover:text-red-900">
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-semibold text-gray-900">
              {editingTeam ? 'Edit Team / Course' : 'Add Team / Course'}
            </h3>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Department</label>
                <select
                  value={form.department_id}
                  onChange={(e) => setForm((p) => ({ ...p, department_id: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  required
                >
                  <option value="">Select Department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Team / Course Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. GenAI, Data Science, Cloud"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Description (Optional)</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                  className="h-4 w-4 text-indigo-600 rounded"
                />
                <span>Active (visible in new ticket dropdown)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamsPage;
