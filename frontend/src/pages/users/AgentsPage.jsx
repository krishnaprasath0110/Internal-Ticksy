import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { userService } from '../../services/user';
import { getDepartments } from '../../services/department';
import { getTeams } from '../../services/team';
import { useAuth } from '../../context/AuthContext';
import { isAdmin, formatRoleLabel } from '../../utils/roles';
import { toast } from 'react-toastify';
import AgentForm from '../../components/users/AgentForm';
import {
  Pencil,
  Trash2,
  ArrowLeftRight,
  Plus,
  ChevronDown,
  UserCog,
  UserPlus,
  UserMinus,
} from 'lucide-react';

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

  // Row Actions Dropdown state
  const [openActionMenu, setOpenActionMenu] = useState(null);
  const actionMenuRef = useRef(null);
  const actionTriggerRef = useRef(null);

  useEffect(() => {
    fetchAll();
  }, []);

  useEffect(() => {
    if (!openActionMenu) return undefined;

    const handleMouseDown = (e) => {
      if (actionMenuRef.current && actionMenuRef.current.contains(e.target)) return;
      if (actionTriggerRef.current && actionTriggerRef.current.contains(e.target)) return;
      setOpenActionMenu(null);
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpenActionMenu(null);
    };
    const handleClose = () => setOpenActionMenu(null);

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleClose);
    window.addEventListener('scroll', handleClose, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleClose);
      window.removeEventListener('scroll', handleClose, true);
    };
  }, [openActionMenu]);

  const toggleActionMenu = (e, agent) => {
    if (openActionMenu?.agent?.id === agent.id) {
      setOpenActionMenu(null);
      return;
    }
    actionTriggerRef.current = e.currentTarget;
    const rect = e.currentTarget.getBoundingClientRect();
    const openUpward = window.innerHeight - rect.bottom < 210 && rect.top > 210;
    setOpenActionMenu({
      agent,
      top: rect.bottom + 6,
      bottom: window.innerHeight - rect.top + 6,
      right: Math.max(8, window.innerWidth - rect.right),
      openUpward,
    });
  };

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
      <div className="flex justify-center items-center h-64">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900 dark:border-zinc-700 dark:border-t-white" />
      </div>
    );
  }

  const targetDeptTeams = teams.filter((t) => String(t.department_id) === String(transferDeptId));

  return (
    <div className="px-4 py-5 sm:px-7 sm:py-6">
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
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
              <div className="surface-card shadow-popover max-w-lg w-full p-6">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
                  Change Role: {roleTarget.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mb-4">
                  Current role: <strong>{formatRoleLabel(roleTarget.role?.name)}</strong>
                </p>
                <form onSubmit={confirmChangeRole} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">New Role</label>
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
                      className="input-field"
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
                        <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                          Department {pickedName === 'department-manager' ? '*' : '(Optional)'}
                        </label>
                        <select
                          value={newRoleDeptId}
                          onChange={(e) => {
                            setNewRoleDeptId(e.target.value);
                            setNewRoleTeamId('');
                          }}
                          className="input-field"
                        >
                          <option value="">None (Global / Initial Triage)</option>
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                      </div>

                      {roleTeams.length > 0 && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Course / Program (Optional)</label>
                          <select
                            value={newRoleTeamId}
                            onChange={(e) => setNewRoleTeamId(e.target.value)}
                            className="input-field"
                          >
                            <option value="">All Courses / Department-wide</option>
                            {roleTeams.map((t) => (
                              <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      {!['watcher', 'general-manager'].includes(pickedName) && (
                        <label className="inline-flex items-center text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newRoleInitial}
                            onChange={(e) => setNewRoleInitial(e.target.checked)}
                            className="mr-2 h-4 w-4 accent-[#111827] rounded"
                          />
                          Member of Initial Support Group (Stage 1 Triage)
                        </label>
                      )}
                    </>
                  )}

                  {requiresReassign && (
                    <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 p-4 rounded-xl text-xs space-y-2.5">
                      <p className="font-semibold text-amber-900 dark:text-amber-200">
                        {roleImpact.active_ticket_count} active ticket(s)
                        {roleImpact.is_last_department_manager ? ' / sole Department Manager ownership' : ''} must be reassigned first:
                      </p>
                      <select
                        value={roleReassignId}
                        onChange={(e) => setRoleReassignId(e.target.value)}
                        required
                        className="input-field"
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
                        className="input-field"
                      />
                    </div>
                  )}

                  <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setRoleTarget(null)}
                      className="btn-secondary"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingRole}
                      className="btn-black"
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
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
            <div className="surface-card shadow-popover max-w-lg w-full p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
                Safe Removal: {removeTarget.name}
              </h3>
              {!removalImpact ? (
                <p className="text-xs text-slate-500 py-4">Checking assigned tickets & department manager impact...</p>
              ) : (
                <form onSubmit={confirmSafeRemove} className="space-y-4">
                  <div className="bg-slate-50 dark:bg-zinc-950/50 border border-slate-200/80 dark:border-zinc-800 rounded-xl p-4 text-xs space-y-1.5">
                    <p>
                      <span className="font-semibold">Role:</span> {formatRoleLabel(removalImpact.role_name)}
                    </p>
                    <p>
                      <span className="font-semibold">Active Unresolved Tickets:</span>{' '}
                      <span className={removalImpact.active_ticket_count > 0 ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                        {removalImpact.active_ticket_count}
                      </span>
                    </p>
                    {removalImpact.is_last_department_manager && (
                      <p className="text-rose-600 font-semibold">
                        Warning: Sole active Department Manager for {removalImpact.department_name}. Replacement manager required.
                      </p>
                    )}
                  </div>

                  {(removalImpact.requires_ticket_reassignment || removalImpact.requires_manager_replacement) && (
                    <div className="space-y-3 border-t border-slate-100 dark:border-zinc-800 pt-3">
                      <div className="flex gap-4 text-xs font-medium">
                        <label className="inline-flex items-center cursor-pointer">
                          <input
                            type="radio"
                            checked={removeMode === 'existing'}
                            onChange={() => setRemoveMode('existing')}
                            className="mr-1.5 accent-[#111827]"
                          />
                          Select Existing User
                        </label>
                        <label className="inline-flex items-center cursor-pointer">
                          <input
                            type="radio"
                            checked={removeMode === 'inline'}
                            onChange={() => setRemoveMode('inline')}
                            className="mr-1.5 accent-[#111827]"
                          />
                          Create Replacement Inline
                        </label>
                      </div>

                      {removeMode === 'existing' ? (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                            Transfer Ownership &amp; Tickets To
                          </label>
                          <select
                            value={replacementUserId}
                            onChange={(e) => setReplacementUserId(e.target.value)}
                            required
                            className="input-field"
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
                        <div className="space-y-2.5 bg-slate-50 dark:bg-zinc-950/40 p-4 rounded-xl border border-slate-200/80 dark:border-zinc-800">
                          <input
                            type="text"
                            placeholder="Replacement Full Name"
                            value={inlineRep.name}
                            onChange={(e) => setInlineRep({ ...inlineRep, name: e.target.value })}
                            required
                            className="input-field"
                          />
                          <input
                            type="email"
                            placeholder="Replacement Email"
                            value={inlineRep.email}
                            onChange={(e) => setInlineRep({ ...inlineRep, email: e.target.value })}
                            required
                            className="input-field"
                          />
                          <input
                            type="password"
                            placeholder="Password (optional - auto-generated if blank)"
                            value={inlineRep.password}
                            onChange={(e) => setInlineRep({ ...inlineRep, password: e.target.value })}
                            className="input-field"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Removal Note (Optional)</label>
                    <input
                      type="text"
                      value={removeReason}
                      onChange={(e) => setRemoveReason(e.target.value)}
                      placeholder="e.g. Left team / Role change"
                      className="input-field"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(null)}
                      className="btn-secondary"
                    >
                      Cancel
                    </button>
                    {removalImpact.can_remove_directly && removalImpact.role_name !== 'admin' && (
                      <button
                        type="button"
                        onClick={confirmPermanentDelete}
                        disabled={removing}
                        className="btn-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {removing ? 'Deleting...' : 'Delete Permanently'}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={removing}
                      className="btn-black"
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
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center z-50 p-4">
            <div className="surface-card shadow-popover max-w-lg w-full p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
                Transfer User: {transferTarget.name}
              </h3>
              <form onSubmit={confirmTransfer} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Target Department</label>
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
                    className="input-field"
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
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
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
                      className="input-field"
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
                  <div className={`p-3.5 rounded-xl text-xs border ${
                    transferPreview.requires_reassignment
                      ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-200'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-200'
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
                          className="input-field mt-2"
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
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Transfer Reason (Optional)</label>
                  <input
                    type="text"
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="e.g. Moving from Data Science to VLSI program"
                    className="input-field"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setTransferTarget(null)}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={transferring}
                    className="btn-black"
                  >
                    {transferring ? 'Transferring...' : 'Confirm Transfer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                Users &amp; Organization Roster
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Manage Admins, General Managers, Department Managers, Watchers, Initial Triage Agents, and Department Agents.
              </p>
            </div>
            {adminUser && (
              <button
                type="button"
                onClick={() => {
                  setSelectedAgent(null);
                  setShowAgentForm(true);
                }}
                className="btn-black w-full sm:w-auto"
              >
                <Plus className="h-3.5 w-3.5" />
                Add User / Agent
              </button>
            )}
          </div>

          <div className="surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200/80 dark:divide-zinc-800">
                <thead className="bg-slate-50/80 dark:bg-zinc-950/60">
                  <tr>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">User</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Role &amp; Triage Group</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Department / Course</th>
                    <th className="px-5 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                    {adminUser && (
                      <th className="px-5 py-3 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Admin Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800 bg-white dark:bg-zinc-900 text-xs">
                  {agents.map((agent) => (
                    <tr key={agent.id} className="dialer-row hover:bg-slate-50/80 dark:hover:bg-zinc-800/40">
                      <td className="px-5 py-3.5 whitespace-nowrap font-semibold text-slate-900 dark:text-zinc-100">
                        {agent.name}
                        <div className="text-[11px] text-slate-400 font-normal">{agent.email}</div>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200">
                            {formatRoleLabel(agent.role?.name)}
                          </span>
                          {agent.is_initial_agent && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900">
                              Initial Triage
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        {agent.department ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                              {agent.department.name}
                            </span>
                            {agent.team && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                                {agent.team.name}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">Global / Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                            agent.is_active
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {agent.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {adminUser && (
                        <td className="px-5 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={(e) => toggleActionMenu(e, agent)}
                              aria-haspopup="menu"
                              aria-expanded={openActionMenu?.agent?.id === agent.id}
                              className="btn-secondary !px-2.5 !py-1.5 text-[11px]"
                            >
                              Actions
                              <ChevronDown
                                className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                                  openActionMenu?.agent?.id === agent.id ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {agent.id !== currentUser?.id && agent.role?.name !== 'admin' && (
                              <button
                                type="button"
                                onClick={() => openSafeRemove(agent)}
                                className="btn-danger !px-2.5 !py-1.5 text-[11px]"
                                title={agent.is_active ? 'Safe Remove / Delete' : 'Permanently Delete from DB'}
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            )}
                          </div>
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

      {openActionMenu &&
        createPortal(
          <div
            ref={actionMenuRef}
            role="menu"
            style={{
              position: 'fixed',
              right: `${openActionMenu.right}px`,
              ...(openActionMenu.openUpward
                ? { bottom: `${openActionMenu.bottom}px` }
                : { top: `${openActionMenu.top}px` }),
            }}
            className="z-50 w-56 rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5 shadow-popover space-y-0.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const target = openActionMenu.agent;
                setOpenActionMenu(null);
                handleEdit(target);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <Pencil className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              Edit Details
            </button>

            {openActionMenu.agent.is_active && openActionMenu.agent.id !== currentUser?.id && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = openActionMenu.agent;
                  setOpenActionMenu(null);
                  openChangeRole(target);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <UserCog className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                Change Role
              </button>
            )}

            {openActionMenu.agent.is_active &&
              ['agent', 'department-manager'].includes(openActionMenu.agent.role?.name) && (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = openActionMenu.agent;
                      setOpenActionMenu(null);
                      openTransferModal(target);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    Transfer Dept / Course
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const target = openActionMenu.agent;
                      setOpenActionMenu(null);
                      handleToggleInitialGroup(target);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    {openActionMenu.agent.is_initial_agent ? (
                      <>
                        <UserMinus className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                        Remove Initial Triage
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        Add to Initial Triage
                      </>
                    )}
                  </button>
                </>
              )}
          </div>,
          document.body
        )}
    </div>
  );
};

export default AgentsPage;
