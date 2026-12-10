import React, { useState } from 'react';
import { User, Shield, Building2, Layers } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLES, formatRoleLabel } from '../../utils/roles';

function ProfilePage() {
  const { user } = useAuth();
  const [isEditing] = useState(false);
  const [formData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [error] = useState('');
  const [success] = useState('');

  const handleChange = () => {};

  const handleSubmit = (e) => {
    e.preventDefault();
  };

  // Helper function to render role-specific information
  const renderRoleSpecificInfo = () => {
    if (!user) return null;

    const isDelegatedAdmin =
      user.role?.name === ROLES.DEPARTMENT_MANAGER && Boolean(user.is_delegated_admin);
    const departmentList =
      user.user_departments?.length > 0
        ? user.user_departments.map((ud) => ud.department).filter(Boolean)
        : user.department
          ? [user.department]
          : [];

    return (
      <div className="surface-card p-6 mt-5">
        <div className="md:grid md:grid-cols-3 md:gap-6">
          <div className="md:col-span-1">
            <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Shield className="h-4 w-4 text-slate-400" />
              Role Information
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Details specific to your role in the system
            </p>
          </div>
          <div className="mt-5 md:mt-0 md:col-span-2">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Role</label>
                <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/40 px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                  {user.role?.name ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] text-white dark:bg-zinc-800 px-3 py-0.5 text-xs font-medium">
                      {formatRoleLabel(user.role.name)}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">Not assigned</span>
                  )}
                  {isDelegatedAdmin && (
                    <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 text-amber-700 dark:bg-amber-950/60 dark:border-amber-900 dark:text-amber-300 px-2.5 py-0.5 text-[11px] font-medium">
                      Acting Admin (Delegated)
                    </span>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-zinc-800 pt-4">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 mb-2">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  Assigned Department
                </label>
                <div className="flex flex-wrap gap-2">
                  {departmentList.length > 0 ? (
                    departmentList.map((dept) => (
                      <span
                        key={dept.id || dept.name}
                        className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-900 dark:text-emerald-300 px-3 py-0.5 text-xs font-medium"
                      >
                        {dept.name}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-zinc-400">
                      {user.role?.name === ROLES.ADMIN ? 'All departments (System Admin)' : 'No department assigned'}
                    </span>
                  )}
                </div>
              </div>

              {user.team && (
                <div className="border-t border-slate-100 dark:border-zinc-800 pt-4">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 mb-2">
                    <Layers className="h-3.5 w-3.5 text-slate-400" />
                    Assigned Team
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <span className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200/80 text-sky-700 dark:bg-sky-950/60 dark:border-sky-900 dark:text-sky-300 px-3 py-0.5 text-xs font-medium">
                      {user.team.name}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
      <div className="max-w-4xl mx-auto px-4 py-5 sm:px-7 sm:py-6">
        <div className="mb-5">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Profile
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            Your account identity and assigned workspace permissions
          </p>
        </div>

        <div className="surface-card bg-gradient-to-br from-slate-50/70 via-white to-white dark:from-zinc-900 dark:to-zinc-900 p-6">
          <div className="md:grid md:grid-cols-3 md:gap-6">
            <div className="md:col-span-1">
              <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <User className="h-4 w-4 text-slate-400" />
                Personal Information
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                Your account profile details
              </p>
            </div>
            <div className="mt-5 md:mt-0 md:col-span-2">
              {error && (
                <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs">
                  {error}
                </div>
              )}
              {success && (
                <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl text-xs">
                  {success}
                </div>
              )}
              <form onSubmit={handleSubmit}>
                <div className="grid grid-cols-6 gap-4">
                  <div className="col-span-6 sm:col-span-4">
                    <label htmlFor="name" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                      Name
                    </label>
                    <input
                      type="text"
                      name="name"
                      id="name"
                      value={formData.name}
                      onChange={handleChange}
                      disabled={!isEditing}
                      className="input-field disabled:bg-slate-50/80 dark:disabled:bg-zinc-950/40"
                    />
                  </div>

                  <div className="col-span-6 sm:col-span-4">
                    <label htmlFor="email" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      name="email"
                      id="email"
                      value={formData.email}
                      onChange={handleChange}
                      disabled={!isEditing}
                      className="input-field disabled:bg-slate-50/80 dark:disabled:bg-zinc-950/40"
                    />
                  </div>

                  {isEditing && (
                    <>
                      <div className="col-span-6 sm:col-span-4">
                        <label htmlFor="currentPassword" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                          Current Password
                        </label>
                        <input
                          type="password"
                          name="currentPassword"
                          id="currentPassword"
                          value={formData.currentPassword}
                          onChange={handleChange}
                          className="input-field"
                        />
                      </div>

                      <div className="col-span-6 sm:col-span-4">
                        <label htmlFor="newPassword" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                          New Password
                        </label>
                        <input
                          type="password"
                          name="newPassword"
                          id="newPassword"
                          value={formData.newPassword}
                          onChange={handleChange}
                          className="input-field"
                        />
                      </div>

                      <div className="col-span-6 sm:col-span-4">
                        <label htmlFor="confirmPassword" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          name="confirmPassword"
                          id="confirmPassword"
                          value={formData.confirmPassword}
                          onChange={handleChange}
                          className="input-field"
                        />
                      </div>
                    </>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>

        {/* Role-specific information section */}
        {renderRoleSpecificInfo()}
      </div>
  );
}

export default ProfilePage;
