import api from './api';

export const notificationService = {
  getNotifications: async (unreadOnly = false, limit = 30) => {
    const response = await api.get('/notifications/', {
      params: { unread_only: unreadOnly, limit },
    });
    return response.data;
  },
  markAsRead: async (notificationId) => {
    const response = await api.put(`/notifications/${notificationId}/read`);
    return response.data;
  },
  markAllAsRead: async () => {
    const response = await api.put('/notifications/read-all');
    return response.data;
  },
};
