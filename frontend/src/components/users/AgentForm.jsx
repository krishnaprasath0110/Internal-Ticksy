import React, { useState, useEffect } from 'react';
import { userService } from '../../services/user';
import { getTeams } from '../../services/team';
import { useAuth } from '../../context/AuthContext';
import { isAdmin } from '../../utils/roles';
import { toast } from 'react-toastify';
import { useTheme } from '../../context/ThemeContext';

const AgentForm = ({ user, agents, setAgents, onSubmit, onClose }) => {
  const { isDark } = useTheme();
  const { user: currentUser } = useAuth();
  const primaryAdmin = isAdmin(currentUser);

  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    role_id: user?.role_id || '',
    department_id: user?.department_id || user?.department?.id || '',
    team_id: user?.team_id || user?.team?.id || '',
    password: '',
    is_active: user?.is_active ?? true,
    is_initial_agent: user?.is_initial_agent ?? false,
  });

  const [roles, setRoles] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [rolesData, departmentsData, teamsData] = await Promise.all([
          userService.getRoles(),
          userService.getDepartments(),
          getTeams(null, false),
        ]);
        setRoles(rolesData || []);
        setDepartments(departmentsData || []);
        setTeams(Array.isArray(teamsData) ? teamsData : []);
        setError(null);
      } catch (err) {
        setError(err.message || 'Failed to fetch form data');
        toast.error('Failed to load roles and departments');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
      ...(name === 'department_id' ? { team_id: '' } : {}),
    }));
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();

    if (!formData.name.trim() || !formData.email.trim() || !formData.role_id) {
      toast.error('Please fill in name, email, and role');
      return;
    }

    const selectedRoleObj = roles.find((r) => String(r.id) === String(formData.role_id));
    const roleName = selectedRoleObj?.name || '';
    const requiresDept = ['department-manager'].includes(roleName);

    if (requiresDept && !formData.department_id) {
      toast.error('Department Managers must be assigned to a department');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const submitData = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        role_id: parseInt(formData.role_id, 10),
        department_id: formData.department_id ? parseInt(formData.department_id, 10) : null,
        team_id: formData.team_id ? parseInt(formData.team_id, 10) : null,
        is_active: formData.is_active,
        is_initial_agent: !['watcher', 'general-manager'].includes(roleName) && Boolean(formData.is_initial_agent),
      };

      if (formData.password.trim()) {
        submitData.password = formData.password.trim();
      }

      await onSubmit(submitData);
    } catch (err) {
      const msg = err?.detail || err?.message || 'Failed to save user';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full flex items-center justify-center z-50">
      <div className={`relative p-6 rounded-lg shadow-xl max-w-md w-full mx-4 ${isDark ? 'bg-gray-800 text-white' : 'bg-white text-gray-900'}`}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">
            {user ? 'Edit User / Agent' : 'Add User / Agent'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-xl font-bold"
          >
            &times;
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
          </div>
        ) : (
          <form onSubmit={handleFormSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-red-100 text-red-700 rounded text-sm">{error}</div>
            )}

            <div>
              <label className="block text-sm font-medium mb-1">Full Name</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                className={`w-full px-3 py-2 border rounded-md ${isDark ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-300'}`}
                placeholder="Rahul Sharma"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Work Email</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                className={`w-full px-3 py-2 border rounded-md ${isDark ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-300'}`}
                placeholder="rahul@company.com"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Role</label>
              <select
                name="role_id"
                value={formData.role_id}
                onChange={handleChange}
                required
                className={`w-full px-3 py-2 border rounded-md ${isDark ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-300'}`}
              >
                <option value="">Select Role</option>
                {roles
                  .filter((role) => !['employee', 'candidate', 'department-supervisor'].includes(role.name))
                  .filter((role) => primaryAdmin || role.name !== 'admin')
                  .map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name} {role.description ? `(${role.description})` : ''}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Department (Optional for Global / Triage roles)</label>
              <select
                name="department_id"
                value={formData.department_id}
                onChange={handleChange}
                className={`w-full px-3 py-2 border rounded-md ${isDark ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-300'}`}
              >
                <option value="">None (Global / Initial Triage)</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>

            {teams.some((t) => String(t.department_id) === String(formData.department_id)) && (
              <div>
                <label className="block text-sm font-medium mb-1">Course / Program (Optional)</label>
                <select
                  name="team_id"
                  value={formData.team_id}
                  onChange={handleChange}
                  className={`w-full px-3 py-2 border rounded-md ${isDark ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-300'}`}
                >
                  <option value="">All Courses / Programs (Department-wide)</option>
                  {teams
                    .filter((t) => String(t.department_id) === String(formData.department_id))
                    .map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium mb-1">
                {user ? 'New Password (leave blank to keep current)' : 'Password (leave blank to auto-generate)'}
              </label>
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                className={`w-full px-3 py-2 border rounded-md ${isDark ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-300'}`}
                placeholder="••••••••"
              />
            </div>

            <div className="space-y-2 pt-1">
              {!['watcher', 'general-manager'].includes(
                roles.find((r) => String(r.id) === String(formData.role_id))?.name
              ) && (
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="is_initial_agent"
                    name="is_initial_agent"
                    checked={Boolean(formData.is_initial_agent)}
                    onChange={handleChange}
                    className="h-4 w-4 text-emerald-600 border-gray-300 rounded"
                  />
                  <label htmlFor="is_initial_agent" className="ml-2 block text-sm">
                    Initial Support Group (Stage 1 Triage)
                  </label>
                </div>
              )}
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="is_active"
                  name="is_active"
                  checked={formData.is_active}
                  onChange={handleChange}
                  className="h-4 w-4 text-indigo-600 border-gray-300 rounded"
                />
                <label htmlFor="is_active" className="ml-2 block text-sm">
                  Active Account
                </label>
              </div>
            </div>

            <div className="flex justify-end space-x-3 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : user ? 'Update User' : 'Create User'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default AgentForm;
