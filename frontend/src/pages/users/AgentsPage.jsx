import React, { useState, useEffect } from 'react';
import { userService } from '../../services/user';
import { getDepartments } from '../../services/department';
import { getTeams } from '../../services/team';
import { useAuth } from '../../context/AuthContext';
import { isAdmin, formatRoleLabel } from '../../utils/roles';
import { toast } from 'react-toastify';
import AgentForm from '../../components/users/AgentForm';
import { PencilIcon, TrashIcon, SwitchHorizontalIcon } from '@heroicons/react/outline';

const AgentsPage = () => {
  const { user: currentUser } = useAuth();
  const adminUser = isAdmin(currentUser);
  const [agents, setAgents] = useState([]);
  const [roles, setRoles] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showAgentForm, setShowAgentForm] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState(null);

  // Change Role Modal state (assign / promote / demote Watcher & other roles)
  const [roleTarget, setRoleTarget] = useState(null);
  const [roleImpact, setRoleImpact] = useState(null);
  const [newRoleId, setNewRoleId] = useState('');
  const [newRoleDeptId, setNewRoleDeptId] = useState('');
  const [newRoleTeamId, setNewRoleTeamId] = useState('');
  const [newRoleInitial, setNewRoleInitial] = useState(false);
  const [roleReassignId, setRoleReassignId] = useState('');
  const [roleReason, setRoleReason] = useState('');
  const [savingRole, setSavingRole] = useState(false);

  // Safe Removal Wizard state
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removalImpact, setRemovalImpact] = useState(null);
  const [removeMode, setRemoveMode] = useState('existing'); // 'existing' | 'inline'
  const [replacementUserId, setReplacementUserId] = useState('');
  const [inlineRep, setInlineRep] = useState({ name: '', email: '', password: '' });
  const [removeReason, setRemoveReason] = useState('');
  const [removing, setRemoving] = useState(false);

  // Transfer Modal state
  const [transferTarget, setTransferTarget] = useState(null);
  const [transferDeptId, setTransferDeptId] = useState('');
  const [transferTeamId, setTransferTeamId] = useState('');
  const [transferPreview, setTransferPreview] = useState(null);
  const [reassignUserId, setReassignUserId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferring, setTransferring] = useState(false);

  useEffect(() => {
    fetchAll();
  }, []);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [usersResp, rolesResp, deptResp, teamsResp] = await Promise.all([
        userService.getUsers(),
        userService.getRoles(),
        getDepartments(),
        getTeams(null, false),
      ]);
      setAgents(usersResp || []);
      setRoles(
        (Array.isArray(rolesResp) ? rolesResp : []).filter(
          (r) => !['employee', 'candidate', 'department-supervisor'].includes(r.name)
        )
      );
      setDepartments(Array.isArray(deptResp) ? deptResp : []);
      setTeams(Array.isArray(teamsResp) ? teamsResp : []);
    } catch (error) {
      toast.error('Failed to load users and organization data');
    } finally {
      setLoading(false);
    }
  };

  const openChangeRole = async (agent) => {
    setRoleTarget(agent);
    setNewRoleId(agent.role_id ? String(agent.role_id) : '');
    setNewRoleDeptId(agent.department_id ? String(agent.department_id) : '');
    setNewRoleTeamId(agent.team_id ? String(agent.team_id) : '');
    setNewRoleInitial(Boolean(agent.is_initial_agent));
    setRoleReassignId('');
    setRoleReason('');
    setRoleImpact(null);
    try {
      const impact = await userService.getRemovalImpact(agent.id);
      setRoleImpact(impact);
    } catch (_) {}
  };

  const confirmChangeRole = async (e) => {
    e.preventDefault();
    if (!roleTarget || !newRoleId) return;
    const selectedRoleObj = roles.find((r) => String(r.id) === String(newRoleId));
    const targetRoleName = selectedRoleObj?.name || '';
    if (targetRoleName === 'department-manager' && !newRoleDeptId) {
      toast.error('Department Manager role requires a department');
      return;
    }

    const leavingManager =
      roleTarget.role?.name === 'department-manager' && targetRoleName !== 'department-manager';
    const needsReassign =
      roleImpact &&
      ((targetRoleName === 'watcher' && roleImpact.active_ticket_count > 0) ||
        ((targetRoleName === 'watcher' || leavingManager) && roleImpact.is_last_department_manager));

    if (needsReassign && !roleReassignId) {
      toast.error('Please select a replacement user for active tickets / department manager duty');
      return;
    }

    try {
      setSavingRole(true);
      await userService.updateUserRole(roleTarget.id, {
        role_id: parseInt(newRoleId, 10),
        department_id: targetRoleName === 'watcher' ? 0 : (newRoleDeptId ? parseInt(newRoleDeptId, 10) : 0),
        team_id: targetRoleName === 'watcher' ? 0 : (newRoleTeamId ? parseInt(newRoleTeamId, 10) : 0),
        is_initial_agent: !['watcher', 'general-manager'].includes(targetRoleName) && newRoleInitial,
        reassign_to_user_id: roleReassignId ? parseInt(roleReassignId, 10) : null,
        reason: roleReason.trim() || null,
      });
      toast.success(`Role updated for ${roleTarget.name} -> ${formatRoleLabel(targetRoleName)}`);
      setRoleTarget(null);
      setRoleImpact(null);
      await fetchAll();
    } catch (err) {
      toast.error(err?.detail || 'Failed to change user role');
    } finally {
      setSavingRole(false);
    }
  };

  const handleEdit = (agent) => {
    setSelectedAgent(agent);
    setShowAgentForm(true);
  };

  const openSafeRemove = async (agent) => {
    try {
      setRemoveTarget(agent);
      setRemovalImpact(null);
      setReplacementUserId('');
      setInlineRep({ name: '', email: '', password: '' });
      setRemoveReason('');
      const impact = await userService.getRemovalImpact(agent.id);
      setRemovalImpact(impact);
      setRemoveMode('existing');
    } catch (err) {
      toast.error(err?.detail || 'Failed to check user removal impact');
      setRemoveTarget(null);
    }
  };

  const confirmSafeRemove = async (e) => {
    e.preventDefault();
    if (!removeTarget || !removalImpact) return;
    const needsReplacement =
      removalImpact.requires_ticket_reassignment || removalImpact.requires_manager_replacement;

    if (needsReplacement && removeMode === 'existing' && !replacementUserId) {
      toast.error('Please select a replacement user or create a new replacement inline');
      return;
    }
    if (needsReplacement && removeMode === 'inline' && (!inlineRep.name.trim() || !inlineRep.email.trim())) {
      toast.error('Please enter name and email for the replacement user');
      return;
    }

    try {
      setRemoving(true);
      const payload = { reason: removeReason.trim() || null };
      if (removeMode === 'existing' && replacementUserId) {
        payload.replacement_user_id = parseInt(replacementUserId, 10);
      } else if (removeMode === 'inline' && inlineRep.name.trim()) {
        payload.create_replacement_user = {
          name: inlineRep.name.trim(),
          email: inlineRep.email.trim(),
          password: inlineRep.password.trim() || null,
          department_id: removeTarget.department_id,
          team_id: removeTarget.team_id,
          is_initial_agent: Boolean(removeTarget.is_initial_agent),
        };
      }

      const res = await userService.safeRemoveUser(removeTarget.id, payload);
      if (res?.generated_password) {
        toast.success(`User removed cleanly. Replacement created (temp password: ${res.generated_password})`);
      } else {
        toast.success(`User ${removeTarget.name} deactivated safely (${res?.reassigned_ticket_count || 0} ticket(s) reassigned)`);
      }
      setRemoveTarget(null);
      setRemovalImpact(null);
      await fetchAll();
    } catch (err) {
      toast.error(err?.detail || 'Safe removal blocked or failed');
    } finally {
      setRemoving(false);
    }
  };

  const confirmPermanentDelete = async () => {
    if (!removeTarget || !removalImpact) return;
    if (!window.confirm(`Permanently delete ${removeTarget.name} (${removeTarget.email}) from the database? This cannot be undone.`)) {
      return;
    }
    try {
      setRemoving(true);
      await userService.deleteUser(removeTarget.id, true);
      toast.success(`${removeTarget.name} permanently deleted from database`);
      setRemoveTarget(null);
      setRemovalImpact(null);
      await fetchAll();
    } catch (err) {
      toast.error(err?.detail || 'Permanent delete failed');
    } finally {
      setRemoving(false);
    }
  };

  const openTransferModal = async (agent) => {
    const initDept = agent.department_id ? String(agent.department_id) : (departments[0]?.id ? String(departments[0].id) : '');
    const initTeam = agent.team_id ? String(agent.team_id) : '';
    setTransferTarget(agent);
    setTransferDeptId(initDept);
    setTransferTeamId(initTeam);
    setReassignUserId('');
    setTransferReason('');
    setTransferPreview(null);
    if (initDept) {
      try {
        const preview = await userService.getTransferPreview(agent.id, initDept, initTeam || null);
        setTransferPreview(preview);
      } catch (err) {
        toast.error(err?.detail || 'Failed to preview transfer impact');
      }
    }
  };

  const refreshTransferPreview = async (agentId, deptId, teamId) => {
    if (!agentId || !deptId) return;
    try {
      const preview = await userService.getTransferPreview(agentId, deptId, teamId || null);
      setTransferPreview(preview);
    } catch (err) {
      toast.error(err?.detail || 'Failed to check transfer impact');
    }
  };

  const confirmTransfer = async (e) => {
    e.preventDefault();
    if (!transferTarget || !transferDeptId) {
      toast.error('Please select a target department');
      return;
    }
    if (transferPreview?.requires_reassignment && !reassignUserId) {
      toast.error('Please select an eligible agent to take over incompatible active tickets before transferring');
      return;
    }

    try {
      setTransferring(true);
      const res = await userService.transferUser(transferTarget.id, {
        new_department_id: parseInt(transferDeptId, 10),
        new_team_id: transferTeamId ? parseInt(transferTeamId, 10) : null,
        reassign_to_user_id: reassignUserId ? parseInt(reassignUserId, 10) : null,
        reason: transferReason.trim() || null,
      });
      toast.success(
        `Transferred ${transferTarget.name} cleanly (${res?.reassigned_ticket_count || 0} ticket(s) reassigned)`
      );
      setTransferTarget(null);
      setTransferPreview(null);
      await fetchAll();
    } catch (err) {
      toast.error(err?.detail || 'Failed to transfer user');
    } finally {
      setTransferring(false);
    }
  };

  const handleToggleInitialGroup = async (agent) => {
    try {
      await userService.updateUserRole(agent.id, { is_initial_agent: !agent.is_initial_agent });
      toast.success(
        !agent.is_initial_agent
          ? `${agent.name} added to Initial Triage Group`
          : `${agent.name} removed from Initial Triage Group`
      );
      await fetchAll();
    } catch (err) {
      toast.error(err?.detail || 'Failed to update Initial Triage membership');
    }
  };

  const handleFormSubmit = async (formData) => {
    try {
      setLoading(true);
      if (selectedAgent) {
        await userService.updateUser(selectedAgent.id, formData);
        toast.success('User updated successfully');
      } else {
        const res = await userService.createUser(formData);
        if (res?.generated_password) {
          toast.success(`User created! Temp password: ${res.generated_password}`);
        } else {
          toast.success('User created successfully');
        }
      }
      setShowAgentForm(false);
      setSelectedAgent(null);
      await fetchAll();
    } catch (error) {
      const errorMessage = error?.detail || error?.response?.data?.detail || 'Failed to save user';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  const targetDeptTeams = teams.filter((t) => String(t.department_id) === String(transferDeptId));

  return (
    <div className="min-h-screen py-2 sm:py-4 px-0 sm:px-4 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {showAgentForm && (
          <div className="relative z-50">
            <AgentForm
              user={selectedAgent}
              agents={agents}
              setAgents={setAgents}
              onClose={() => {
                setShowAgentForm(false);
                setSelectedAgent(null);
              }}
              onSubmit={handleFormSubmit}
            />
          </div>
        )}

        {/* Change Role Modal (assign / promote / demote Watcher & operational roles) */}
        {roleTarget && (() => {
          const pickedRole = roles.find((r) => String(r.id) === String(newRoleId));
          const pickedName = pickedRole?.name || '';
          const roleTeams = teams.filter((t) => String(t.department_id) === String(newRoleDeptId));
          const leavingMgr = roleTarget.role?.name === 'department-manager' && pickedName !== 'department-manager';
          const requiresReassign =
            roleImpact &&
            ((pickedName === 'watcher' && roleImpact.active_ticket_count > 0) ||
              ((pickedName === 'watcher' || leavingMgr) && roleImpact.is_last_department_manager));

          return (
            <div className="fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-1">
                  Change Role: {roleTarget.name}
                </h3>
                <p className="text-xs text-gray-500 mb-4">
                  Current role: <strong>{formatRoleLabel(roleTarget.role?.name)}</strong>
                </p>
                <form onSubmit={confirmChangeRole} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">New Role</label>
                    <select
                      value={newRoleId}
                      onChange={(e) => {
                        setNewRoleId(e.target.value);
                        const nextRole = roles.find((r) => String(r.id) === e.target.value)?.name;
                        if (['watcher', 'general-manager'].includes(nextRole)) {
                          setNewRoleInitial(false);
                        }
                      }}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                    >
                      <option value="">Select Role</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {formatRoleLabel(r.name)} ({r.name})
                        </option>
                      ))}
                    </select>
                  </div>

                  {pickedName !== 'watcher' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Department {pickedName === 'department-manager' ? '*' : '(Optional)'}
                        </label>
                        <select
                          value={newRoleDeptId}
                          onChange={(e) => {
                            setNewRoleDeptId(e.target.value);
                            setNewRoleTeamId('');
                          }}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                        >
                          <option value="">None (Global / Initial Triage)</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                      </div>

                      {roleTeams.length > 0 && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Course / Program (Optional)</label>
                          <select
                            value={newRoleTeamId}
                            onChange={(e) => setNewRoleTeamId(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                          >
                            <option value="">All Courses / Department-wide</option>
                            {roleTeams.map((t) => (
                              <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      {!['watcher', 'general-manager'].includes(pickedName) && (
                        <label className="inline-flex items-center text-sm text-gray-700">
                          <input
                            type="checkbox"
                            checked={newRoleInitial}
                            onChange={(e) => setNewRoleInitial(e.target.checked)}
                            className="mr-2"
                          />
                          Member of Initial Support Group (Stage 1 Triage)
                        </label>
                      )}
                    </>
                  )}

                  {requiresReassign && (
                    <div className="bg-amber-50 border border-amber-200 p-3 rounded-md text-sm space-y-2">
                      <p className="font-semibold text-amber-900">
                        {roleImpact.active_ticket_count} active ticket(s)
                        {roleImpact.is_last_department_manager ? ' / sole Department Manager ownership' : ''} must be reassigned first:
                      </p>
                      <select
                        value={roleReassignId}
                        onChange={(e) => setRoleReassignId(e.target.value)}
                        required
                        className="w-full px-3 py-2 border border-amber-300 rounded-md text-sm bg-white"
                      >
                        <option value="">-- Select Replacement User --</option>
                        {(roleImpact.eligible_replacements || []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.role_name}{c.department_name ? ` - ${c.department_name}` : ''})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={roleReason}
                        onChange={(e) => setRoleReason(e.target.value)}
                        placeholder="Optional note for ticket history..."
                        className="w-full px-3 py-1.5 border border-amber-200 rounded text-sm bg-white"
                      />
                    </div>
                  )}

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setRoleTarget(null)}
                      className="px-4 py-2 border border-gray-300 rounded-md text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingRole}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {savingRole ? 'Updating...' : 'Save Role'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}

        {/* Safe Removal Wizard Modal */}
        {removeTarget && (
          <div className="fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-2">
                Safe Removal: {removeTarget.name}
              </h3>
              {!removalImpact ? (
                <p className="text-sm text-gray-500 py-4">Checking assigned tickets & department manager impact...</p>
              ) : (
                <form onSubmit={confirmSafeRemove} className="space-y-4">
                  <div className="bg-gray-50 border border-gray-200 rounded-md p-3 text-sm space-y-1">
                    <p>
                      <span className="font-semibold">Role:</span> {formatRoleLabel(removalImpact.role_name)}
                    </p>
                    <p>
                      <span className="font-semibold">Active Unresolved Tickets:</span>{' '}
                      <span className={removalImpact.active_ticket_count > 0 ? 'text-amber-700 font-bold' : 'text-green-700'}>
                        {removalImpact.active_ticket_count}
                      </span>
                    </p>
                    {removalImpact.is_last_department_manager && (
                      <p className="text-red-700 font-semibold">
                        Warning: Sole active Department Manager for {removalImpact.department_name}. Replacement manager required.
                      </p>
                    )}
                  </div>

                  {(removalImpact.requires_ticket_reassignment || removalImpact.requires_manager_replacement) && (
                    <div className="space-y-3 border-t pt-3">
                      <div className="flex gap-4 text-sm font-medium">
                        <label className="inline-flex items-center">
                          <input
                            type="radio"
                            checked={removeMode === 'existing'}
                            onChange={() => setRemoveMode('existing')}
                            className="mr-1.5"
                          />
                          Select Existing User
                        </label>
                        <label className="inline-flex items-center">
                          <input
                            type="radio"
                            checked={removeMode === 'inline'}
                            onChange={() => setRemoveMode('inline')}
                            className="mr-1.5"
                          />
                          Create Replacement Inline
                        </label>
                      </div>

                      {removeMode === 'existing' ? (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Transfer Ownership &amp; Tickets To
                          </label>
                          <select
                            value={replacementUserId}
                            onChange={(e) => setReplacementUserId(e.target.value)}
                            required
                            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                          >
                            <option value="">-- Select Active Replacement --</option>
                            {(() => {
                              const all = removalImpact.eligible_replacements || [];
                              const sameDept = all.filter((c) => removalImpact.department_id && c.department_id === removalImpact.department_id);
                              const otherDept = all.filter((c) => !removalImpact.department_id || c.department_id !== removalImpact.department_id);
                              return (
                                <>
                                  {sameDept.length > 0 && (
                                    <optgroup label={`${removalImpact.department_name || 'Same Department'} (Priority)`}>
                                      {sameDept.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.name} ({c.role_name}{c.team_name ? ` - ${c.team_name}` : ''})
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {otherDept.length > 0 && (
                                    <optgroup label="Other Departments & Global">
                                      {otherDept.map((c) => (
                                        <option key={c.id} value={c.id}>
                                          {c.name} ({c.role_name}{c.department_name ? ` - ${c.department_name}` : ''}{c.team_name ? ` / ${c.team_name}` : ''})
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                </>
                              );
                            })()}
                          </select>
                        </div>
                      ) : (
                        <div className="space-y-2 bg-indigo-50 p-3 rounded-md border border-indigo-100">
                          <input
                            type="text"
                            placeholder="Replacement Full Name"
                            value={inlineRep.name}
                            onChange={(e) => setInlineRep({ ...inlineRep, name: e.target.value })}
                            required
                            className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm"
                          />
                          <input
                            type="email"
                            placeholder="Replacement Email"
                            value={inlineRep.email}
                            onChange={(e) => setInlineRep({ ...inlineRep, email: e.target.value })}
                            required
                            className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm"
                          />
                          <input
                            type="password"
                            placeholder="Password (optional - auto-generated if blank)"
                            value={inlineRep.password}
                            onChange={(e) => setInlineRep({ ...inlineRep, password: e.target.value })}
                            className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Removal Note (Optional)</label>
                    <input
                      type="text"
                      value={removeReason}
                      onChange={(e) => setRemoveReason(e.target.value)}
                      placeholder="e.g. Left team / Role change"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(null)}
                      className="px-4 py-2 border border-gray-300 rounded-md text-sm"
                    >
                      Cancel
                    </button>
                    {removalImpact.can_remove_directly && removalImpact.role_name !== 'admin' && (
                      <button
                        type="button"
                        onClick={confirmPermanentDelete}
                        disabled={removing}
                        className="px-4 py-2 bg-red-700 text-white rounded-md text-sm font-medium hover:bg-red-800 disabled:opacity-50"
                      >
                        {removing ? 'Deleting...' : 'Delete Permanently (DB)'}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={removing}
                      className="px-4 py-2 bg-amber-600 text-white rounded-md text-sm font-medium hover:bg-amber-700 disabled:opacity-50"
                    >
                      {removing ? 'Processing...' : 'Confirm Safe Removal'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Department & Program Transfer Modal */}
        {transferTarget && (
          <div className="fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-2">
                Transfer User: {transferTarget.name}
              </h3>
              <form onSubmit={confirmTransfer} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Target Department</label>
                  <select
                    value={transferDeptId}
                    onChange={(e) => {
                      const nextDept = e.target.value;
                      setTransferDeptId(nextDept);
                      setTransferTeamId('');
                      setReassignUserId('');
                      refreshTransferPreview(transferTarget.id, nextDept, null);
                    }}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  >
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {targetDeptTeams.length > 0 && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Target Course / Program (Optional)
                    </label>
                    <select
                      value={transferTeamId}
                      onChange={(e) => {
                        const nextTeam = e.target.value;
                        setTransferTeamId(nextTeam);
                        setReassignUserId('');
                        refreshTransferPreview(transferTarget.id, transferDeptId, nextTeam || null);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                    >
                      <option value="">Department-wide (No Specific Course)</option>
                      {targetDeptTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {transferPreview && (
                  <div className={`p-3 rounded-md text-sm border ${
                    transferPreview.requires_reassignment
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-green-50 border-green-200 text-green-800'
                  }`}>
                    {transferPreview.requires_reassignment ? (
                      <>
                        <p className="font-semibold">
                          {transferPreview.incompatible_ticket_count} active ticket(s) in {transferPreview.old_department_name || 'current scope'}
                          {transferPreview.old_team_name ? ` (${transferPreview.old_team_name})` : ''} must be reassigned first:
                        </p>
                        <select
                          value={reassignUserId}
                          onChange={(e) => setReassignUserId(e.target.value)}
                          required
                          className="mt-2 w-full px-3 py-2 border border-amber-300 rounded-md text-sm bg-white text-gray-900"
                        >
                          <option value="">-- Select Agent to Inherit Active Tickets --</option>
                          {(transferPreview.eligible_assignees || []).map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.role_name}{a.team_name ? ` - ${a.team_name}` : ''})
                            </option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <p>No conflicting active tickets — ready to transfer directly.</p>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Transfer Reason (Optional)</label>
                  <input
                    type="text"
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="e.g. Moving from Data Science to VLSI program"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setTransferTarget(null)}
                    className="px-4 py-2 border border-gray-300 rounded-md text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={transferring}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {transferring ? 'Transferring...' : 'Confirm Transfer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <div className="px-4 py-4 sm:py-6">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6 gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-gray-900">Users &amp; Organization Roster</h1>
              <p className="text-sm text-gray-500 mt-1">
                Manage Admins, General Managers, Department Managers, Watchers, Initial Triage Agents, and Department Agents.
              </p>
            </div>
            {adminUser && (
              <button
                onClick={() => {
                  setSelectedAgent(null);
                  setShowAgentForm(true);
                }}
                className="w-full sm:w-auto bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 transition-colors font-medium"
              >
                + Add User / Agent
              </button>
            )}
          </div>

          <div className="shadow overflow-x-auto border border-gray-200 sm:rounded-lg bg-white">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">User</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role &amp; Triage Group</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department / Course</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  {adminUser && (
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Admin Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 text-sm">
                {agents.map((agent) => (
                  <tr key={agent.id}>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900">
                      {agent.name}
                      <div className="text-xs text-gray-400 font-normal">{agent.email}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                          {formatRoleLabel(agent.role?.name)}
                        </span>
                        {agent.is_initial_agent && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Initial Triage
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {agent.department ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            {agent.department.name}
                          </span>
                          {agent.team && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                              {agent.team.name}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400">Global / Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          agent.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {agent.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {adminUser && (
                      <td className="px-4 py-3 whitespace-nowrap space-x-2">
                        <button
                          onClick={() => handleEdit(agent)}
                          className="text-indigo-600 hover:text-indigo-900 inline-flex items-center"
                          title="Edit User Details"
                        >
                          <PencilIcon className="h-4 w-4" />
                        </button>
                        {agent.is_active && agent.id !== currentUser?.id && (
                          <button
                            onClick={() => openChangeRole(agent)}
                            className="text-xs px-2 py-0.5 rounded border border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100"
                            title="Change / Promote / Demote Role (including Watcher)"
                          >
                            Change Role
                          </button>
                        )}
                        {agent.is_active && ['agent', 'department-manager'].includes(agent.role?.name) && (
                          <>
                            <button
                              onClick={() => openTransferModal(agent)}
                              className="text-blue-600 hover:text-blue-900 inline-flex items-center text-xs px-2 py-0.5 border border-blue-200 rounded bg-blue-50"
                              title="Transfer Department / Course"
                            >
                              <SwitchHorizontalIcon className="h-3.5 w-3.5 mr-1" />
                              Transfer
                            </button>
                            <button
                              onClick={() => handleToggleInitialGroup(agent)}
                              className={`text-xs px-2 py-0.5 rounded border ${
                                agent.is_initial_agent
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'border-gray-200 bg-gray-50 text-gray-600'
                              }`}
                              title="Toggle Initial Support Group (Stage 1 Triage)"
                            >
                              {agent.is_initial_agent ? 'Remove Initial' : 'Add Initial'}
                            </button>
                          </>
                        )}
                        {agent.id !== currentUser?.id && agent.role?.name !== 'admin' && (
                          <button
                            onClick={() => openSafeRemove(agent)}
                            className="text-red-600 hover:text-red-900 inline-flex items-center"
                            title={agent.is_active ? 'Safe Remove / Delete' : 'Permanently Delete from DB'}
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgentsPage;
