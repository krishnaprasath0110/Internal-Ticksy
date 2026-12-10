import React, { useState } from 'react';

const DepartmentForm = ({ department, onSubmit, onCancel }) => {
  const [formData, setFormData] = useState({
    name: department?.name || '',
    description: department?.description || '',
    tat_hours: department?.tat_hours ?? '',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const parsedTat = formData.tat_hours === '' || formData.tat_hours === null
      ? null
      : Number(formData.tat_hours);
    onSubmit({
      name: formData.name,
      description: formData.description,
      tat_hours: parsedTat && parsedTat > 0 ? parsedTat : null,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="name" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
          Name
        </label>
        <input
          type="text"
          name="name"
          id="name"
          required
          value={formData.name}
          onChange={handleChange}
          className="input-field"
        />
      </div>

      <div>
        <label htmlFor="description" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
          Description
        </label>
        <textarea
          name="description"
          id="description"
          rows={3}
          value={formData.description}
          onChange={handleChange}
          className="input-field"
        />
      </div>

      <div>
        <label htmlFor="tat_hours" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
          Department TAT (Hours)
        </label>
        <input
          type="number"
          name="tat_hours"
          id="tat_hours"
          min="0.5"
          step="0.5"
          placeholder="e.g. 6 (leave blank for global SLA)"
          value={formData.tat_hours}
          onChange={handleChange}
          className="input-field"
        />
        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
          Stage 1 starts at Low. After 1&times; TAT hours: Low &rarr; Medium. After 2&times; TAT hours: Medium &rarr; High (Overbreached).
        </p>
      </div>

      <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
        <button
          type="button"
          onClick={onCancel}
          className="btn-secondary"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="btn-black"
        >
          {department ? 'Update' : 'Create'}
        </button>
      </div>
    </form>
  );
};

export default DepartmentForm;
