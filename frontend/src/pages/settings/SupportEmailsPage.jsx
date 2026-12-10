import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Mail, Plus, RefreshCw, Pencil, Trash2, Power } from 'lucide-react';
import Modal from '../../components/common/Modal';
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
    <div className="px-4 py-5 sm:px-7 sm:py-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Official Support Email Accounts
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Incoming complaint emails sent to these addresses automatically create Stage 1 Initial Triage tickets.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handlePollNow}
            disabled={polling}
            className="btn-secondary"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${polling ? 'animate-spin' : ''}`} />
            {polling ? 'Polling...' : 'Poll Now'}
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="btn-black"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Support Inbox
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900 dark:border-zinc-700 dark:border-t-white" />
        </div>
      ) : accounts.length === 0 ? (
        <div className="surface-card p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
          <Mail className="h-6 w-6 mx-auto mb-2 text-slate-400" />
          No official support email accounts configured yet. Add 2–3 company support inboxes to begin email ingestion.
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200/80 dark:divide-zinc-800 text-xs">
              <thead className="bg-slate-50/80 dark:bg-zinc-950/60">
                <tr>
                  <th className="px-5 py-3 text-left font-semibold text-slate-500 uppercase tracking-wider text-[11px]">Inbox Label</th>
                  <th className="px-5 py-3 text-left font-semibold text-slate-500 uppercase tracking-wider text-[11px]">Support Email</th>
                  <th className="px-5 py-3 text-left font-semibold text-slate-500 uppercase tracking-wider text-[11px]">IMAP Server</th>
                  <th className="px-5 py-3 text-left font-semibold text-slate-500 uppercase tracking-wider text-[11px]">Last Polled</th>
                  <th className="px-5 py-3 text-left font-semibold text-slate-500 uppercase tracking-wider text-[11px]">Status</th>
                  <th className="px-5 py-3 text-right font-semibold text-slate-500 uppercase tracking-wider text-[11px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
                {accounts.map((acc) => (
                  <tr key={acc.id} className="dialer-row hover:bg-slate-50/80 dark:hover:bg-zinc-800/40">
                    <td className="px-5 py-4 font-semibold text-slate-900 dark:text-zinc-100">{acc.display_name || acc.email_address}</td>
                    <td className="px-5 py-4 text-slate-700 dark:text-zinc-300">{acc.email_address}</td>
                    <td className="px-5 py-4 text-slate-500 dark:text-zinc-400">
                      {acc.imap_host}:{acc.imap_port} {acc.use_ssl ? '(SSL)' : ''}
                    </td>
                    <td className="px-5 py-4 text-slate-500 dark:text-zinc-400 tabular-nums">
                      {acc.last_checked_at ? new Date(acc.last_checked_at).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          acc.is_active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {acc.is_active ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(acc)}
                          className="btn-black !px-2.5 !py-1 text-[11px]"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(acc)}
                          className="btn-secondary !px-2.5 !py-1 text-[11px]"
                        >
                          <Power className="h-3 w-3" />
                          {acc.is_active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(acc)}
                          className="btn-danger !px-2.5 !py-1 text-[11px]"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editing ? 'Edit Support Email Account' : 'Add Official Support Email'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Inbox Label</label>
            <input
              type="text"
              value={form.display_name}
              onChange={(e) => setForm({ ...form, display_name: e.target.value })}
              placeholder="e.g. Student Support Primary"
              required
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Email Address</label>
            <input
              type="email"
              value={form.email_address}
              onChange={(e) => setForm({ ...form, email_address: e.target.value, imap_username: e.target.value })}
              placeholder="support@company.com"
              required
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">IMAP Host</label>
              <input
                type="text"
                value={form.imap_host}
                onChange={(e) => setForm({ ...form, imap_host: e.target.value })}
                required
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">Port</label>
              <input
                type="number"
                value={form.imap_port}
                onChange={(e) => setForm({ ...form, imap_port: e.target.value })}
                required
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">IMAP Username</label>
            <input
              type="text"
              value={form.imap_username}
              onChange={(e) => setForm({ ...form, imap_username: e.target.value })}
              required
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
              {editing ? 'IMAP Password / App Password (leave blank to keep existing)' : 'IMAP Password / App Password'}
            </label>
            <input
              type="password"
              value={form.imap_password}
              onChange={(e) => setForm({ ...form, imap_password: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex items-center gap-6">
            <label className="inline-flex items-center text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.use_ssl}
                onChange={(e) => setForm({ ...form, use_ssl: e.target.checked })}
                className="mr-2 h-4 w-4 accent-[#111827] rounded"
              />
              Use SSL
            </label>
            <label className="inline-flex items-center text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="mr-2 h-4 w-4 accent-[#111827] rounded"
              />
              Active Polling
            </label>
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-black"
            >
              {saving ? 'Saving...' : editing ? 'Update Inbox' : 'Create Inbox'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default SupportEmailsPage;
