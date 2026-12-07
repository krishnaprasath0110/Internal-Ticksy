import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { supportEmailService } from '../../services/supportEmail';

const EMPTY_FORM = {
  display_name: '',
  email_address: '',
  imap_host: 'imap.gmail.com',
  imap_port: 993,
  imap_username: '',
  imap_password: '',
  use_ssl: true,
  is_active: true,
};

const SupportEmailsPage = () => {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadAccounts = async () => {
    try {
      setLoading(true);
      const data = await supportEmailService.listAccounts();
      setAccounts(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to load support email accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEdit = (acc) => {
    setEditing(acc);
    setForm({
      display_name: acc.display_name || '',
      email_address: acc.email_address || '',
      imap_host: acc.imap_host || 'imap.gmail.com',
      imap_port: acc.imap_port || 993,
      imap_username: acc.imap_username || acc.email_address || '',
      imap_password: '',
      use_ssl: Boolean(acc.use_ssl ?? true),
      is_active: Boolean(acc.is_active ?? true),
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.display_name.trim() || !form.email_address.trim() || !form.imap_host.trim() || !form.imap_username.trim()) {
      toast.error('Please fill all required inbox fields');
      return;
    }
    if (!editing && !form.imap_password.trim()) {
      toast.error('IMAP password / app password is required');
      return;
    }

    try {
      setSaving(true);
      const payload = {
        display_name: form.display_name.trim(),
        email_address: form.email_address.trim(),
        imap_host: form.imap_host.trim(),
        imap_port: parseInt(form.imap_port, 10) || 993,
        imap_username: form.imap_username.trim(),
        use_ssl: Boolean(form.use_ssl),
        is_active: Boolean(form.is_active),
      };
      if (form.imap_password.trim()) {
        payload.imap_password = form.imap_password.trim();
      }

      if (editing) {
        await supportEmailService.updateAccount(editing.id, payload);
        toast.success('Support inbox updated');
      } else {
        await supportEmailService.createAccount(payload);
        toast.success('Support inbox added');
      }
      setIsModalOpen(false);
      await loadAccounts();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to save support inbox');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc) => {
    try {
      await supportEmailService.updateAccount(acc.id, { is_active: !acc.is_active });
      toast.success(`${acc.email_address} ${acc.is_active ? 'paused' : 'activated'}`);
      await loadAccounts();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to update status');
    }
  };

  const handleDelete = async (acc) => {
    if (!window.confirm(`Remove support inbox ${acc.email_address}? Historical tickets keep their reference.`)) return;
    try {
      await supportEmailService.deleteAccount(acc.id);
      toast.success('Support inbox removed');
      await loadAccounts();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to remove inbox');
    }
  };

  const handlePollNow = async () => {
    try {
      setPolling(true);
      await supportEmailService.pollNow();
      toast.success('Checked all active support inboxes');
      await loadAccounts();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to poll email accounts');
    } finally {
      setPolling(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Official Support Email Accounts</h1>
          <p className="text-sm text-gray-500 mt-1">
            Incoming complaint emails sent to these addresses automatically create Stage 1 Initial Triage tickets.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handlePollNow}
            disabled={polling}
            className="px-4 py-2 text-sm font-medium border border-indigo-300 text-indigo-700 bg-indigo-50 rounded-md hover:bg-indigo-100 disabled:opacity-50"
          >
            {polling ? 'Polling...' : 'Poll Now'}
          </button>
          <button
            onClick={openCreate}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700"
          >
            + Add Support Inbox
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-gray-500">Loading configured inboxes...</div>
      ) : accounts.length === 0 ? (
        <div className="bg-white rounded-lg shadow border border-gray-200 p-8 text-center text-gray-500">
          No official support email accounts configured yet. Add 2–3 company support inboxes to begin email ingestion.
        </div>
      ) : (
        <div className="bg-white shadow rounded-lg border border-gray-200 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left font-medium text-gray-500 uppercase text-xs">Inbox Label</th>
                <th className="px-5 py-3 text-left font-medium text-gray-500 uppercase text-xs">Support Email</th>
                <th className="px-5 py-3 text-left font-medium text-gray-500 uppercase text-xs">IMAP Server</th>
                <th className="px-5 py-3 text-left font-medium text-gray-500 uppercase text-xs">Last Polled</th>
                <th className="px-5 py-3 text-left font-medium text-gray-500 uppercase text-xs">Status</th>
                <th className="px-5 py-3 text-right font-medium text-gray-500 uppercase text-xs">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {accounts.map((acc) => (
                <tr key={acc.id}>
                  <td className="px-5 py-4 font-semibold text-gray-900">{acc.display_name || acc.email_address}</td>
                  <td className="px-5 py-4 text-gray-700">{acc.email_address}</td>
                  <td className="px-5 py-4 text-gray-500">
                    {acc.imap_host}:{acc.imap_port} {acc.use_ssl ? '(SSL)' : ''}
                  </td>
                  <td className="px-5 py-4 text-gray-500">
                    {acc.last_checked_at ? new Date(acc.last_checked_at).toLocaleString() : 'Never'}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        acc.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {acc.is_active ? 'Active' : 'Paused'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right space-x-3">
                    <button
                      onClick={() => openEdit(acc)}
                      className="text-indigo-600 hover:text-indigo-900 font-medium"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleToggleActive(acc)}
                      className="text-amber-600 hover:text-amber-900 font-medium"
                    >
                      {acc.is_active ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      onClick={() => handleDelete(acc)}
                      className="text-red-600 hover:text-red-900 font-medium"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              {editing ? 'Edit Support Email Account' : 'Add Official Support Email'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Inbox Label</label>
                <input
                  type="text"
                  value={form.display_name}
                  onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                  placeholder="e.g. Student Support Primary"
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                <input
                  type="email"
                  value={form.email_address}
                  onChange={(e) => setForm({ ...form, email_address: e.target.value, imap_username: e.target.value })}
                  placeholder="support@company.com"
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">IMAP Host</label>
                  <input
                    type="text"
                    value={form.imap_host}
                    onChange={(e) => setForm({ ...form, imap_host: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Port</label>
                  <input
                    type="number"
                    value={form.imap_port}
                    onChange={(e) => setForm({ ...form, imap_port: e.target.value })}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">IMAP Username</label>
                <input
                  type="text"
                  value={form.imap_username}
                  onChange={(e) => setForm({ ...form, imap_username: e.target.value })}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {editing ? 'IMAP Password / App Password (leave blank to keep existing)' : 'IMAP Password / App Password'}
                </label>
                <input
                  type="password"
                  value={form.imap_password}
                  onChange={(e) => setForm({ ...form, imap_password: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md"
                />
              </div>
              <div className="flex items-center gap-6">
                <label className="inline-flex items-center text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.use_ssl}
                    onChange={(e) => setForm({ ...form, use_ssl: e.target.checked })}
                    className="mr-2"
                  />
                  Use SSL
                </label>
                <label className="inline-flex items-center text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    className="mr-2"
                  />
                  Active Polling
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 rounded-md text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editing ? 'Update Inbox' : 'Create Inbox'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SupportEmailsPage;
