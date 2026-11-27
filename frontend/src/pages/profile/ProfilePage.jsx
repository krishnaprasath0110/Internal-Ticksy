import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
// import MainLayout from '../../components/layout/MainLayout';
import { Chip, Divider } from '@mui/material';
import { ROLES } from '../../utils/roles';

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
      <div className="bg-white shadow px-4 py-5 sm:rounded-lg sm:p-6 mt-6">
        <div className="md:grid md:grid-cols-3 md:gap-6">
          <div className="md:col-span-1">
            <h3 className="text-lg font-medium leading-6 text-gray-900">Role Information</h3>
            <p className="mt-1 text-sm text-gray-500">
              Details specific to your role in the system
            </p>
          </div>
          <div className="mt-5 md:mt-0 md:col-span-2">
            <div className="grid grid-cols-6 gap-6">
              <div className="col-span-6 sm:col-span-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <div className="text-sm text-gray-900 bg-gray-100 rounded-md px-3 py-2 flex flex-wrap items-center gap-2">
                  {user.role?.name ? (
                    <Chip 
                      label={user.role.name.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} 
                      color="primary" 
                      variant="outlined" 
                    />
                  ) : 'Not assigned'}
                  {isDelegatedAdmin && (
                    <Chip
                      label="Acting Admin (Delegated)"
                      color="warning"
                      size="small"
                    />
                  )}
                </div>
              </div>

              <div className="col-span-6">
                <Divider className="my-3" />
                <label className="block text-sm font-medium text-gray-700 mb-1">Assigned Department</label>
                <div className="flex flex-wrap gap-2">
                  {departmentList.length > 0 ? (
                    departmentList.map((dept) => (
                      <Chip 
                        key={dept.id || dept.name} 
                        label={dept.name} 
                        color="success" 
                        variant="outlined"
                        className="mb-2" 
                      />
                    ))
                  ) : (
                    <span className="text-sm text-gray-500">
                      {user.role?.name === ROLES.ADMIN ? 'All departments (System Admin)' : 'No department assigned'}
                    </span>
                  )}
                </div>
              </div>

              {user.team && (
                <div className="col-span-6">
                  <Divider className="my-3" />
                  <label className="block text-sm font-medium text-gray-700 mb-1">Assigned Team</label>
                  <div className="flex flex-wrap gap-2">
                    <Chip
                      label={user.team.name}
                      color="info"
                      variant="outlined"
                      className="mb-2"
                    />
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
      <div className="max-w-4xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="bg-white shadow px-4 py-5 sm:rounded-lg sm:p-6">
          <div className="md:grid md:grid-cols-3 md:gap-6">
            <div className="md:col-span-1">
              <h3 className="text-lg font-medium leading-6 text-gray-900">Profile</h3>
              <p className="mt-1 text-sm text-gray-500">
                Your Personal Information
              </p>
            </div>
            <div className="mt-5 md:mt-0 md:col-span-2">
              {error && (
                <div className="mb-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
                  {error}
                </div>
              )}
              {success && (
                <div className="mb-4 bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded">
                  {success}
                </div>
              )}
              <form onSubmit={handleSubmit}>
                <div className="grid grid-cols-6 gap-6">
                  <div className="col-span-6 sm:col-span-4">
                    <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                      Name
                    </label>
                    <input
                      type="text"
                      name="name"
                      id="name"
                      value={formData.name}
                      onChange={handleChange}
                      disabled={!isEditing}
                      className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    />
                  </div>

                  <div className="col-span-6 sm:col-span-4">
                    <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                      Email
                    </label>
                    <input
                      type="email"
                      name="email"
                      id="email"
                      value={formData.email}
                      onChange={handleChange}
                      disabled={!isEditing}
                      className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                    />
                  </div>

                  {isEditing && (
                    <>
                      <div className="col-span-6 sm:col-span-4">
                        <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700">
                          Current Password
                        </label>
                        <input
                          type="password"
                          name="currentPassword"
                          id="currentPassword"
                          value={formData.currentPassword}
                          onChange={handleChange}
                          className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        />
                      </div>

                      <div className="col-span-6 sm:col-span-4">
                        <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700">
                          New Password
                        </label>
                        <input
                          type="password"
                          name="newPassword"
                          id="newPassword"
                          value={formData.newPassword}
                          onChange={handleChange}
                          className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        />
                      </div>

                      <div className="col-span-6 sm:col-span-4">
                        <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700">
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          name="confirmPassword"
                          id="confirmPassword"
                          value={formData.confirmPassword}
                          onChange={handleChange}
                          className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
                        />
                      </div>
                    </>
                  )}
                </div>

                {/* <div className="mt-6 flex justify-end space-x-3">
                  {!isEditing ? (
                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      className="bg-blue-600 text-white py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                      Edit Profile
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsEditing(false)}
                        className="bg-white py-2 px-4 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="bg-blue-600 text-white py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                      >
                        Save Changes
                      </button>
                    </>
                  )}
                </div> */}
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
