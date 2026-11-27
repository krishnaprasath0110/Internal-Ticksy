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
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label htmlFor="name" className={`block text-sm font-medium ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>
          Name
        </label>
        <input
          type="text"
          name="name"
          id="name"
          value={formData.name}
          onChange={handleChange}
          className={`mt-1 block w-full rounded-md shadow-sm focus:ring-indigo-500 sm:text-sm ${
            isDark
              ? 'bg-gray-700 border-gray-600 text-white focus:border-indigo-500'
              : 'border-gray-300 focus:border-indigo-500'
          }`}
          required
        />
      </div>

      <div>
        <label htmlFor="description" className={`block text-sm font-medium ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>
          Description
        </label>
        <textarea
          name="description"
          id="description"
          value={formData.description}
          onChange={handleChange}
          className={`mt-1 block w-full rounded-md shadow-sm focus:ring-indigo-500 sm:text-sm ${
            isDark
              ? 'bg-gray-700 border-gray-600 text-white focus:border-indigo-500'
              : 'border-gray-300 focus:border-indigo-500'
          }`}
        />
      </div>

      <div>
        <label htmlFor="department_id" className={`block text-sm font-medium ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>
          Department
        </label>
        <select
          name="department_id"
          id="department_id"
          value={formData.department_id}
          onChange={handleChange}
          className={`mt-1 block w-full rounded-md shadow-sm focus:ring-indigo-500 sm:text-sm ${
            isDark
              ? 'bg-gray-700 border-gray-600 text-white focus:border-indigo-500'
              : 'border-gray-300 focus:border-indigo-500'
          }`}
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
        <label htmlFor="tat_minutes" className={`block text-sm font-medium ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>
          SLA / TAT (minutes)
        </label>
        <input
          type="number"
          name="tat_minutes"
          id="tat_minutes"
          value={formData.tat_minutes}
          onChange={handleChange}
          className={`mt-1 block w-full rounded-md shadow-sm focus:ring-indigo-500 sm:text-sm ${
            isDark
              ? 'bg-gray-700 border-gray-600 text-white focus:border-indigo-500'
              : 'border-gray-300 focus:border-indigo-500'
          }`}
          required
          min="1"
        />
        <p className={`mt-1 text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
          Equivalent to {Number(((parseInt(formData.tat_minutes, 10) || 0) / 60).toFixed(1))} hr(s) — auto-escalation &amp; Overdue apply whichever is tighter between Category TAT and global SLA settings.
        </p>
      </div>

      <div className="flex justify-end space-x-3">
        <button
          type="button"
          onClick={onCancel}
          className={`px-4 py-2 text-sm font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 ${
            isDark
              ? 'bg-gray-600 text-gray-200 hover:bg-gray-500'
              : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
          }`}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading}
          className={`px-4 py-2 text-sm font-medium text-white rounded-md focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 ${
            loading
              ? 'bg-indigo-400 cursor-not-allowed'
              : 'bg-indigo-600 hover:bg-indigo-700'
          }`}
        >
          {loading ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  );
};

export default CategoryForm;
