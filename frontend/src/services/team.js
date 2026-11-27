import api from './api';

export const getTeams = async (departmentId = null, includeInactive = false) => {
  const params = {};
  if (departmentId) params.department_id = departmentId;
  if (includeInactive) params.include_inactive = true;
  const response = await api.get('/teams/', { params });
  return response.data;
};

export const createTeam = async (payload) => {
  const response = await api.post('/teams/', payload);
  return response.data;
};

export const updateTeam = async (teamId, payload) => {
  const response = await api.put(`/teams/${teamId}`, payload);
  return response.data;
};

export const deleteOrDeactivateTeam = async (teamId) => {
  const response = await api.delete(`/teams/${teamId}`);
  return response.data;
};
