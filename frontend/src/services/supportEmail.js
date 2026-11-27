import api from './api';
import { getAuthHeader } from './auth';

export const supportEmailService = {
  async listAccounts() {
    const res = await api.get('/support-emails/', { headers: { ...getAuthHeader() } });
    return res.data;
  },

  async createAccount(payload) {
    const res = await api.post('/support-emails/', payload, {
      headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
    });
    return res.data;
  },

  async updateAccount(id, payload) {
    const res = await api.put(`/support-emails/${id}`, payload, {
      headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
    });
    return res.data;
  },

  async deleteAccount(id) {
    const res = await api.delete(`/support-emails/${id}`, {
      headers: { ...getAuthHeader() },
    });
    return res.data;
  },

  async pollNow() {
    const res = await api.post('/support-emails/poll-now', {}, {
      headers: { ...getAuthHeader() },
    });
    return res.data;
  },
};
