import React, { useState, useEffect } from 'react';
import { getDepartments, createDepartment, updateDepartment, deleteDepartment } from '../../services/department';
import DepartmentForm from '../../components/departments/DepartmentForm';
import Modal from '../../components/common/Modal';
import { toast } from 'react-toastify';
import { Building2, Plus, Pencil, Trash2, Clock } from 'lucide-react';

const DepartmentsPage = () => {
  const [departments, setDepartments] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDepartments();
  }, []);

  const fetchDepartments = async () => {
    try {
      const data = await getDepartments();
      setDepartments(data);
    } catch (error) {
      console.error('Error fetching departments:', error);
      toast.error('Failed to fetch departments');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = () => {
    setSelectedDepartment(null);
    setIsModalOpen(true);
  };

  const handleEdit = (department) => {
    setSelectedDepartment(department);
    setIsModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this department?')) {
      try {
        await deleteDepartment(id);
        toast.success('Department deleted successfully');
        fetchDepartments();
      } catch (error) {
        console.error('Error deleting department:', error);
        toast.error('Failed to delete department');
      }
    }
  };

  const handleSubmit = async (formData) => {
    try {
      if (selectedDepartment) {
        await updateDepartment(selectedDepartment.id, formData);
        toast.success('Department updated successfully');
      } else {
        await createDepartment(formData);
        toast.success('Department created successfully');
      }
      setIsModalOpen(false);
      fetchDepartments();
    } catch (error) {
      console.error('Error saving department:', error);
      toast.error('Failed to save department');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900 dark:border-zinc-700 dark:border-t-white" />
      </div>
    );
  }

  return (
    <div className="px-4 py-5 sm:px-7 sm:py-6 space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Departments
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            Organize support routing queues and department-level SLA targets
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreate}
          className="btn-black"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Department
        </button>
      </div>

      <div className="surface-card overflow-hidden">
        {departments.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
            <Building2 className="h-6 w-6 mx-auto mb-2 text-slate-400" />
            No departments configured yet. Click <strong>Add Department</strong> to create your first department.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
            {departments.map((department) => (
              <li
                key={department.id}
                className="dialer-row px-5 py-4 sm:px-6 hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{department.name}</h2>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900">
                        <Clock className="h-3 w-3" />
                        {department.tat_hours
                          ? `TAT: ${department.tat_hours}h (Med @ ${department.tat_hours}h • High/Breach @ ${department.tat_hours * 2}h)`
                          : 'Global SLA'}
                      </span>
                    </div>
                    {department.description && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{department.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleEdit(department)}
                      className="btn-black !px-2.5 !py-1 text-[11px]"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(department.id)}
                      className="btn-danger !px-2.5 !py-1 text-[11px]"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedDepartment ? 'Edit Department' : 'Add Department'}
      >
        <DepartmentForm
          department={selectedDepartment}
          onSubmit={handleSubmit}
          onCancel={() => setIsModalOpen(false)}
        />
      </Modal>
    </div>
  );
};

export default DepartmentsPage;
