import React, { useState, useEffect } from 'react';
import { getDepartments } from '../../services/department';
import { useTheme } from '../../context/ThemeContext';

const CategoryForm = ({ category, onSubmit, onCancel }) => {
  const { isDark } = useTheme();
  const [loading, setLoading] = useState(false);
  const [departments, setDepartments] = useState([]);
  const [formData, setFormData] = useState({
    name: category?.name || '',
    description: category?.description || '',
    department_id: category?.department_id || '',
    tat_minutes: category?.tat_minutes || 1440
  });

  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const data = await getDepartments();
        setDepartments(data);
      } catch (error) {
        console.error('Error fetching departments:', error);
      }
    };

    fetchDepartments();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await onSubmit({
        ...formData,
        department_id: parseInt(formData.department_id, 10),
        tat_minutes: parseInt(formData.tat_minutes, 10) || 1440
      });
      onCancel();
    } catch (error) {
      console.error('Error submitting form:', error);
    } finally {
      setLoading(false);
    }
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
          value={formData.name}
          onChange={handleChange}
          className="input-field"
          required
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
        <label htmlFor="department_id" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
          Department
        </label>
        <select
          name="department_id"
          id="department_id"
          value={formData.department_id}
          onChange={handleChange}
          className="input-field"
          required
        >
          <option value="">Select a department</option>
          {departments.map(dept => (
            <option key={dept.id} value={dept.id}>
              {dept.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="tat_minutes" className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
          SLA / TAT (minutes)
        </label>
        <input
          type="number"
          name="tat_minutes"
          id="tat_minutes"
          value={formData.tat_minutes}
          onChange={handleChange}
          className="input-field"
          required
          min="1"
        />
        <p className={`mt-1.5 text-[11px] ${isDark ? 'text-zinc-400' : 'text-slate-500'}`}>
          Equivalent to {Number(((parseInt(formData.tat_minutes, 10) || 0) / 60).toFixed(1))} hr(s) — auto-escalation &amp; Overdue apply whichever is tighter between Category TAT and global SLA settings.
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
          disabled={loading}
          className="btn-black"
        >
          {loading ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  );
};

export default CategoryForm;
