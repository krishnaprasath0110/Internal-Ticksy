import React, { useState, useEffect } from 'react';
import { m } from 'framer-motion';
import { Paperclip, X, AlertCircle, Send } from 'lucide-react';
import { getCategories } from '../../services/category';
import { getDepartments } from '../../services/department';
import { getTeams } from '../../services/team';

const NewTicketForm = ({ onSubmit, onCancel }) => {
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    priority: 'low',
    department_id: '',
    team_id: '',
    category_id: '',
    attachments: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [teams, setTeams] = useState([]);
  const [filteredCategories, setFilteredCategories] = useState([]);

  const MAX_FILE_SIZE = 5 * 1024 * 1024;
  const MAX_FILES = 3;

  useEffect(() => {
    Promise.all([getDepartments(), getCategories(), getTeams(null, false)])
      .then(([depts, cats, teamList]) => {
        setDepartments(Array.isArray(depts) ? depts : []);
        setCategories(Array.isArray(cats) ? cats : []);
        setTeams(Array.isArray(teamList) ? teamList : []);
      })
      .catch(() => setError('Failed to load routing options'));
  }, []);

  useEffect(() => {
    if (formData.department_id) {
      const deptCats = categories.filter(
        (c) => c.department_id === parseInt(formData.department_id, 10)
      );
      setFilteredCategories(deptCats);
      setFormData((prev) => ({ ...prev, team_id: '', category_id: '' }));
    } else {
      setFilteredCategories([]);
    }
  }, [formData.department_id, categories]);

  const handleChange = (e) => {
    const { name, value, files } = e.target;
    if (name === 'attachments' && files?.length > 0) {
      const newFiles = Array.from(files);
      if (formData.attachments.length + newFiles.length > MAX_FILES) {
        setError(`You can only upload up to ${MAX_FILES} files at a time`);
        return;
      }
      if (newFiles.some((f) => f.size > MAX_FILE_SIZE)) {
        setError('Each file must be smaller than 5MB');
        return;
      }
      setFormData((prev) => ({ ...prev, attachments: [...prev.attachments, ...newFiles] }));
      setError(null);
      e.target.value = '';
    } else if (['category_id', 'department_id', 'team_id'].includes(name)) {
      setFormData((prev) => ({ ...prev, [name]: parseInt(value, 10) || '' }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!formData.title.trim() || !formData.description.trim()) {
      setError('Please provide both a title and description.');
      setLoading(false);
      return;
    }

    try {
      const payload = new FormData();
      payload.append('title', formData.title.trim());
      payload.append('description', formData.description.trim());
      payload.append('priority', formData.priority || 'low');
      if (formData.department_id) payload.append('department_id', formData.department_id);
      if (formData.team_id) payload.append('team_id', formData.team_id);
      if (formData.category_id) payload.append('category_id', formData.category_id);
      formData.attachments.forEach((f) => payload.append('attachments', f));
      await onSubmit(payload);
    } catch (err) {
      setError(err?.detail || err?.message || 'Failed to create ticket');
    } finally {
      setLoading(false);
    }
  };

  const deptTeams = teams.filter(
    (t) => !formData.department_id || String(t.department_id) === String(formData.department_id)
  );

  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-2xl px-4 py-6 sm:px-6"
    >
      <div className="surface-card p-6 sm:p-7">
        <div className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            New Ticket
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Submit a support request to Initial Triage or route directly to a department.
          </p>
        </div>

      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="title" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1.5">
            Subject <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            name="title"
            id="title"
            required
            value={formData.title}
            onChange={handleChange}
            placeholder="Brief summary of your issue"
            className="input-field"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="priority" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
              Priority
            </label>
            <select
              name="priority"
              id="priority"
              value={formData.priority}
              onChange={handleChange}
              className="input-field !text-xs"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>

          <div>
            <label htmlFor="department_id" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
              Routing Target
            </label>
            <select
              name="department_id"
              id="department_id"
              value={formData.department_id}
              onChange={handleChange}
              className="input-field !text-xs"
            >
              <option value="">Initial Support Group (Stage 1)</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>Direct to {d.name}</option>
              ))}
            </select>
          </div>

          {formData.department_id && (
            <div>
              <label htmlFor="category_id" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                Category
              </label>
              <select
                name="category_id"
                id="category_id"
                value={formData.category_id}
                onChange={handleChange}
                className="input-field !text-xs"
              >
                <option value="">Select category (optional)</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          {formData.department_id && deptTeams.length > 0 && (
            <div>
              <label htmlFor="team_id" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                Course / Team
              </label>
              <select
                name="team_id"
                id="team_id"
                value={formData.team_id}
                onChange={handleChange}
                className="input-field !text-xs"
              >
                <option value="">Select team (optional)</option>
                {deptTeams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="description" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
            Description <span className="text-rose-500">*</span>
          </label>
          <textarea
            name="description"
            id="description"
            rows={5}
            required
            value={formData.description}
            onChange={handleChange}
            placeholder="Describe the context, steps to reproduce, or error message..."
            className="input-field"
          />
        </div>

        <div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
            <Paperclip className="h-3.5 w-3.5 text-gray-400" />
            <span>Attach files ({formData.attachments.length}/{MAX_FILES})</span>
            <input
              type="file"
              name="attachments"
              multiple
              onChange={handleChange}
              className="hidden"
              accept="image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
            />
          </label>

          {formData.attachments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {formData.attachments.map((file, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 px-2.5 py-1 text-xs text-gray-700 dark:text-gray-200"
                >
                  <span className="truncate max-w-[160px]">{file.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        attachments: prev.attachments.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-gray-400 hover:text-gray-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-zinc-800">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="btn-secondary"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={loading}
            className="btn-black"
          >
            <Send className="h-3.5 w-3.5" />
            {loading ? 'Submitting...' : 'Create Ticket'}
          </button>
        </div>
      </form>
      </div>
    </m.div>
  );
};

export default NewTicketForm;
