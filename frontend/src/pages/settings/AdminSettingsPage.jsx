import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import api from '../../services/api';
import { getSystemSettings, updateSystemSettings, runMaintenanceNow } from '../../services/settings';

const AdminSettingsPage = () => {
  const [form, setForm] = useState({
    frt_low_max_hours: 12,
    frt_medium_max_hours: 20,
    frt_high_max_hours: 24,
    sla_low_max_hours: 20,
    sla_medium_max_hours: 45,
    sla_high_max_hours: 70,
    auto_escalate_priority: true,
    auto_escalate_overbreached: true,
    auto_archive_enabled: false,
    auto_archive_after_hours: 168,
    notify_initial_agents_email: false,
  });
  const [meta, setMeta] = useState({
    email_configured: false,
    smtp_host: '',
    emails_from_email: '',
    updated_at: null,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [polling, setPolling] = useState(false);
  const [runningMaintenance, setRunningMaintenance] = useState(false);

  const handlePollNow = async () => {
    setPolling(true);
    try {
      await api.post('/support-emails/poll-now');
      toast.success('Email poll completed');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to poll emails');
    } finally {
      setPolling(false);
    }
  };

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await getSystemSettings();
      setForm({
        frt_low_max_hours: data.frt_low_max_hours,
        frt_medium_max_hours: data.frt_medium_max_hours,
        frt_high_max_hours: data.frt_high_max_hours,
        sla_low_max_hours: data.sla_low_max_hours,
        sla_medium_max_hours: data.sla_medium_max_hours,
        sla_high_max_hours: data.sla_high_max_hours,
        auto_escalate_priority: Boolean(data.auto_escalate_priority),
        auto_escalate_overbreached: Boolean(data.auto_escalate_overbreached ?? true),
        auto_archive_enabled: Boolean(data.auto_archive_enabled),
        auto_archive_after_hours: data.auto_archive_after_hours,
        notify_initial_agents_email: Boolean(data.notify_initial_agents_email),
      });
      setMeta({
        email_configured: Boolean(data.email_configured),
        smtp_host: data.smtp_host || '',
        emails_from_email: data.emails_from_email || '',
        updated_at: data.updated_at,
      });
    } catch (err) {
      console.error('Failed to load system settings:', err);
      toast.error(err.response?.data?.detail || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleNumberChange = (field, value) => {
    const parsed = value === '' ? '' : parseInt(value, 10);
    setForm((prev) => ({ ...prev, [field]: Number.isNaN(parsed) ? '' : parsed }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const {
      frt_low_max_hours,
      frt_medium_max_hours,
      frt_high_max_hours,
      sla_low_max_hours,
      sla_medium_max_hours,
      sla_high_max_hours,
      auto_archive_after_hours,
    } = form;

    if (!(0 < frt_low_max_hours && frt_low_max_hours < frt_medium_max_hours && frt_medium_max_hours < frt_high_max_hours)) {
      toast.error('FRT hours must strictly increase: Low < Medium < High');
      return;
    }
    if (!(0 < sla_low_max_hours && sla_low_max_hours < sla_medium_max_hours && sla_medium_max_hours < sla_high_max_hours)) {
      toast.error('SLA aging hours must strictly increase: Low < Medium < High');
      return;
    }
    if (!auto_archive_after_hours || auto_archive_after_hours < 1) {
      toast.error('Auto-archive delay must be at least 1 hour');
      return;
    }

    try {
      setSaving(true);
      const updated = await updateSystemSettings({
        ...form,
        frt_low_max_hours: Number(frt_low_max_hours),
        frt_medium_max_hours: Number(frt_medium_max_hours),
        frt_high_max_hours: Number(frt_high_max_hours),
        sla_low_max_hours: Number(sla_low_max_hours),
        sla_medium_max_hours: Number(sla_medium_max_hours),
        sla_high_max_hours: Number(sla_high_max_hours),
        auto_archive_after_hours: Number(auto_archive_after_hours),
      });
      setMeta((prev) => ({ ...prev, updated_at: updated.updated_at }));
      toast.success('System SLA & TAT settings saved — active tickets recalculated');
    } catch (err) {
      console.error('Failed to save settings:', err);
      toast.error(err.response?.data?.detail || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRunMaintenance = async () => {
    try {
      setRunningMaintenance(true);
      const res = await runMaintenanceNow();
      toast.success(
        `Maintenance complete — Escalated: ${res.escalated_count}, Overdue flagged: ${res.delayed_count}, Archived: ${res.archived_count}`
      );
    } catch (err) {
      console.error('Maintenance failed:', err);
      toast.error(err.response?.data?.detail || 'Failed to run maintenance');
    } finally {
      setRunningMaintenance(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">SLA, Escalation & Archive Settings</h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure ticket timing thresholds, priority escalation, and auto-archiving live without touching backend code.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunMaintenance}
          disabled={runningMaintenance}
          className="px-4 py-2 rounded-lg text-sm font-medium bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {runningMaintenance ? 'Running Check...' : 'Run SLA & Archive Check Now'}
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* SLA Aging Thresholds */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Ticket Resolution Aging (SLA Health)</h2>
              <p className="text-sm text-gray-500">
                Active tickets beyond the High limit (or a category&apos;s stricter TAT) are marked <strong>Overdue</strong> — tickets are <strong>never auto-closed</strong>.
              </p>
            </div>
            <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-green-50 text-green-700 border border-green-200">
              No Auto-Close
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Low (0 to N hours)
              </label>
              <input
                type="number"
                min={1}
                value={form.sla_low_max_hours}
                onChange={(e) => handleNumberChange('sla_low_max_hours', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                required
              />
              <p className="text-xs text-gray-400 mt-1">Default: 20 hrs</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Medium ({form.sla_low_max_hours || 0} to N hours)
              </label>
              <input
                type="number"
                min={2}
                value={form.sla_medium_max_hours}
                onChange={(e) => handleNumberChange('sla_medium_max_hours', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                required
              />
              <p className="text-xs text-gray-400 mt-1">Default: 45 hrs</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                High ({form.sla_medium_max_hours || 0} to N hours — Overdue after)
              </label>
              <input
                type="number"
                min={3}
                value={form.sla_high_max_hours}
                onChange={(e) => handleNumberChange('sla_high_max_hours', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                required
              />
              <p className="text-xs text-gray-400 mt-1">Default: 70 hrs (&gt;{form.sla_high_max_hours || 70}h = Overdue)</p>
            </div>
          </div>

          <label className="flex items-center gap-3 pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.auto_escalate_priority}
              onChange={(e) => setForm((p) => ({ ...p, auto_escalate_priority: e.target.checked }))}
              className="h-4 w-4 text-indigo-600 rounded border-gray-300"
            />
            <span className="text-sm text-gray-700">
              <strong>Auto-escalate ticket priority</strong> (Low → Medium → High) as active tickets cross these hour thresholds
            </span>
          </label>

          <div className="pt-3 mt-2 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-gray-900">Auto-Escalate Overbreached Tickets</p>
              <p className="text-xs text-gray-500">
                When <strong>ON</strong>, overbreached tickets automatically escalate to <strong>High</strong> priority and send a single breach alert email exclusively to the ticket&apos;s assigned <strong>Department Manager</strong> (unassigned tickets never email General Managers or Admins). When <strong>OFF</strong>, manager escalation emails are suppressed.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.auto_escalate_overbreached}
              onClick={async () => {
                const nextVal = !form.auto_escalate_overbreached;
                const nextForm = { ...form, auto_escalate_overbreached: nextVal };
                setForm(nextForm);
                try {
                  await updateSystemSettings(nextForm);
                  toast.success(`Auto-Escalate Overbreached Tickets ${nextVal ? 'enabled' : 'disabled'}`);
                } catch (err) {
                  setForm((p) => ({ ...p, auto_escalate_overbreached: !nextVal }));
                  toast.error(err?.response?.data?.detail || 'Failed to update setting');
                }
              }}
              className="inline-flex items-center gap-2.5 flex-shrink-0 cursor-pointer focus:outline-none"
            >
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  form.auto_escalate_overbreached ? 'bg-indigo-600' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    form.auto_escalate_overbreached ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
              <span className="text-sm font-semibold text-gray-800">
                {form.auto_escalate_overbreached ? 'On' : 'Off'}
              </span>
            </button>
          </div>
        </div>

        {/* First Response Time (FRT) Thresholds */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">First Response Time (FRT) Thresholds</h2>
            <p className="text-sm text-gray-500">
              Controls the Low / Medium / High / Breached buckets shown in Dashboard &ldquo;Open Ticket Analysis&rdquo;.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">FRT Low (0 to N hours)</label>
              <input
                type="number"
                min={1}
                value={form.frt_low_max_hours}
                onChange={(e) => handleNumberChange('frt_low_max_hours', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                required
              />
              <p className="text-xs text-gray-400 mt-1">Default: 12 hrs</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">FRT Medium ({form.frt_low_max_hours || 0} to N hours)</label>
              <input
                type="number"
                min={2}
                value={form.frt_medium_max_hours}
                onChange={(e) => handleNumberChange('frt_medium_max_hours', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                required
              />
              <p className="text-xs text-gray-400 mt-1">Default: 20 hrs</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">FRT High ({form.frt_medium_max_hours || 0} to N hours — Breached after)</label>
              <input
                type="number"
                min={3}
                value={form.frt_high_max_hours}
                onChange={(e) => handleNumberChange('frt_high_max_hours', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                required
              />
              <p className="text-xs text-gray-400 mt-1">Default: 24 hrs</p>
            </div>
          </div>
        </div>

        {/* Initial Ticket Email Notifications */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Initial Ticket Email Notifications</h2>
              <p className="text-sm text-gray-500">
                When <strong>OFF</strong>, newly created or assigned tickets appear normally in agent dashboards without sending initial notification emails. When <strong>ON</strong>, agents receive initial notification emails when a ticket is assigned.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.notify_initial_agents_email}
              onClick={async () => {
                const nextVal = !form.notify_initial_agents_email;
                const nextForm = { ...form, notify_initial_agents_email: nextVal };
                setForm(nextForm);
                try {
                  await updateSystemSettings(nextForm);
                  toast.success(`Initial Ticket Email Notifications ${nextVal ? 'enabled' : 'disabled'}`);
                } catch (err) {
                  setForm((p) => ({ ...p, notify_initial_agents_email: !nextVal }));
                  toast.error(err?.response?.data?.detail || 'Failed to update setting');
                }
              }}
              className="inline-flex items-center gap-2.5 flex-shrink-0 cursor-pointer focus:outline-none"
            >
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  form.notify_initial_agents_email ? 'bg-indigo-600' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    form.notify_initial_agents_email ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
              <span className="text-sm font-semibold text-gray-800">
                {form.notify_initial_agents_email ? 'On' : 'Off'}
              </span>
            </button>
          </div>
          <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between gap-3">
            <span className="text-xs text-gray-500">
              Manually fetch unread emails from configured Microsoft Graph mailboxes now.
            </span>
            <button
              type="button"
              onClick={handlePollNow}
              disabled={polling}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {polling ? 'Polling...' : 'Poll Emails Now'}
            </button>
          </div>
        </div>

        {/* Auto-Archive Solved / Closed Tickets */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Auto-Archive Solved / Closed Tickets</h2>
              <p className="text-sm text-gray-500">
                When <strong>OFF</strong>, closed &amp; resolved tickets stay visible in the main list. When <strong>ON</strong>, they move to <Link to="/tickets?scope=archived" className="text-indigo-600 hover:underline font-medium">Archived Records</Link> after the selected time — <strong>records are never deleted</strong> and can still be reopened or reassigned anytime.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer flex-shrink-0">
              <input
                type="checkbox"
                checked={form.auto_archive_enabled}
                onChange={(e) => setForm((p) => ({ ...p, auto_archive_enabled: e.target.checked }))}
                className="h-5 w-5 text-indigo-600 rounded border-gray-300"
              />
              <span className="text-sm font-semibold text-gray-800">
                {form.auto_archive_enabled ? 'Enabled' : 'Disabled (Off)'}
              </span>
            </label>
          </div>

          {form.auto_archive_enabled && (
            <div className="pt-2 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Archive solved/closed tickets after (hours)
                </label>
                <input
                  type="number"
                  min={1}
                  max={8760}
                  value={form.auto_archive_after_hours}
                  onChange={(e) => handleNumberChange('auto_archive_after_hours', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  required
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: '24 hrs (1d)', hrs: 24 },
                  { label: '72 hrs (3d)', hrs: 72 },
                  { label: '168 hrs (7d)', hrs: 168 },
                  { label: '720 hrs (30d)', hrs: 720 },
                ].map((preset) => (
                  <button
                    key={preset.hrs}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, auto_archive_after_hours: preset.hrs }))}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
                      Number(form.auto_archive_after_hours) === preset.hrs
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={loadSettings}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Reset Unsaved
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Per-Category TAT Management */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Per-Category TAT (Turnaround Time)</h2>
          <p className="text-sm text-gray-500">
            Configure stricter category-level TAT limits (in minutes/hours) alongside global SLA &amp; FRT thresholds.
          </p>
        </div>
        <Link
          to="/categories"
          className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 whitespace-nowrap"
        >
          Manage Category TATs &rarr;
        </Link>
      </div>
    </div>
  );
};

export default AdminSettingsPage;
