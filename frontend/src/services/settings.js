import api from './api';

export const getSystemSettings = async () => {
  const response = await api.get('/settings/');
  return response.data;
};

export const updateSystemSettings = async (payload) => {
  const response = await api.put('/settings/', payload);
  return response.data;
};

export const runMaintenanceNow = async () => {
  const response = await api.post('/settings/run-maintenance');
  return response.data;
};
