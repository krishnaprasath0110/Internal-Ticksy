import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Plus, Pencil, Trash2, Layers, Power } from 'lucide-react';
import Modal from '../../components/common/Modal';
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
    <div className="px-4 py-5 sm:px-7 sm:py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Department Teams &amp; Course Groups
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 max-w-2xl">
            Add sub-teams (e.g. Sales → GenAI, Data Science) so ticket notifications route only to the matching team. Deactivate old courses anytime without losing historical ticket data.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="btn-black self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Team / Course
        </button>
      </div>

      <div className="surface-card bg-gradient-to-r from-slate-50/75 to-white dark:from-zinc-900/90 dark:to-zinc-900 p-4 sm:p-5 flex flex-wrap items-center gap-3.5">
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300">
          <Layers className="h-3.5 w-3.5 text-slate-400" />
          Filter by Department:
        </label>
        <select
          value={selectedDept}
          onChange={(e) => setSelectedDept(e.target.value)}
          className="input-field !w-auto min-w-[200px] !text-xs"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div className="surface-card overflow-hidden">
        {loading ? (
          <div className="p-8 flex justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900 dark:border-zinc-700 dark:border-t-white" />
          </div>
        ) : teams.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
            No sub-teams found for this view. Click <strong>Add Team / Course</strong> to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200/80 dark:divide-zinc-800">
              <thead className="bg-slate-50/80 dark:bg-zinc-950/60">
                <tr>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Team / Course</th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Department</th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Members</th>
                  <th className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
                {teams.map((t) => (
                  <tr
                    key={t.id}
                    className={`dialer-row hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 ${
                      !t.is_active ? 'bg-slate-50/60 dark:bg-zinc-950/30 opacity-75' : ''
                    }`}
                  >
                    <td className="px-6 py-4">
                      <div className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100">{t.name}</div>
                      {t.description && <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{t.description}</div>}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-700 dark:text-zinc-300">{t.department_name || '—'}</td>
                    <td className="px-6 py-4 text-xs font-medium text-slate-700 dark:text-zinc-300 tabular-nums">{t.employee_count}</td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          t.is_active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {t.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="btn-black !px-2.5 !py-1 text-[11px]"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(t)}
                          className="btn-secondary !px-2.5 !py-1 text-[11px]"
                        >
                          <Power className="h-3 w-3" />
                          {t.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        {t.employee_count === 0 && (
                          <button
                            type="button"
                            onClick={() => handleRemove(t)}
                            className="btn-danger !px-2.5 !py-1 text-[11px]"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingTeam ? 'Edit Team / Course' : 'Add Team / Course'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Department</label>
            <select
              value={form.department_id}
              onChange={(e) => setForm((p) => ({ ...p, department_id: e.target.value }))}
              className="input-field"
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
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Team / Course Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. GenAI, Data Science, Cloud"
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Description (Optional)</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="input-field"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
              className="h-4 w-4 accent-[#111827] rounded border-slate-300"
            />
            <span>Active (visible in new ticket dropdown)</span>
          </label>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-black"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default TeamsPage;
