import React, { useState, useEffect } from 'react';
import { getCategories, createCategory, updateCategory, deleteCategory } from '../../services/category';
import { getDepartments } from '../../services/department';
import { userService } from '../../services/user';
import CategoryForm from '../../components/categories/CategoryForm';
import Modal from '../../components/common/Modal';
import { toast } from 'react-toastify';
import { Search, Plus, X, Pencil, Trash2, Tag } from 'lucide-react';

const CategoriesPage = () => {
  const [categories, setCategories] = useState([]);
  const [filteredCategories, setFilteredCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [agents, setAgents] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedAgent, setSelectedAgent] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDepartments();
    fetchCategories();
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [selectedDepartment]);

  useEffect(() => {
    filterCategories();
  }, [categories, searchQuery]);

  const fetchDepartments = async () => {
    try {
      const data = await getDepartments();
      setDepartments(data);
    } catch (error) {
      console.error('Error fetching departments:', error);
      toast.error('Failed to fetch departments');
    }
  };

  const fetchAgents = async () => {
    try {
      const data = await userService.getUsers({ role: 'agent' });
      setAgents(data);
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast.error('Failed to fetch agents');
    }
  };

  const fetchCategories = async () => {
    try {
      const data = await getCategories(selectedDepartment || undefined);
      setCategories(data);
      setFilteredCategories(data);
    } catch (error) {
      console.error('Error fetching categories:', error);
      toast.error('Failed to fetch categories');
    } finally {
      setLoading(false);
    }
  };

  const filterCategories = () => {
    let filtered = [...categories];
    
    // Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        category => 
          category.name.toLowerCase().includes(query) || 
          (category.description && category.description.toLowerCase().includes(query))
      );
    }
    
    // Apply agent filter
    if (selectedAgent) {
      filtered = filtered.filter(
        category => 
          category.users && 
          category.users.some(user => user.id === parseInt(selectedAgent))
      );
    }
    
    setFilteredCategories(filtered);
  };

  const handleCreate = () => {
    setSelectedCategory(null);
    setIsModalOpen(true);
  };

  const handleEdit = (category) => {
    setSelectedCategory(category);
    setIsModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this category?')) {
      try {
        await deleteCategory(id);
        toast.success('Category deleted successfully');
        fetchCategories();
      } catch (error) {
        console.error('Error deleting category:', error);
        toast.error('Failed to delete category');
      }
    }
  };

  const handleSubmit = async (formData) => {
    try {
      if (selectedCategory) {
        await updateCategory(selectedCategory.id, formData);
        toast.success('Category updated successfully');
      } else {
        await createCategory(formData);
        toast.success('Category created successfully');
      }
      setIsModalOpen(false);
      fetchCategories();
    } catch (error) {
      console.error('Error saving category:', error);
      toast.error('Failed to save category');
    }
  };

  const handleDepartmentChange = (e) => {
    setSelectedDepartment(e.target.value);
  };

  const handleAgentChange = (e) => {
    setSelectedAgent(e.target.value);
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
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
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Categories
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
            {filteredCategories.length} {filteredCategories.length === 1 ? 'category' : 'categories'} found
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreate}
          className="btn-black w-full sm:w-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Category
        </button>
      </div>

      {/* Filters Section */}
      <div className="surface-card bg-gradient-to-b from-slate-50/70 to-white dark:from-zinc-900/90 dark:to-zinc-900 p-5">
        <div className="flex items-center justify-between mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200">
            <Tag className="h-3.5 w-3.5 text-slate-400" />
            Filter Categories
          </span>
          {(searchQuery || selectedDepartment || selectedAgent) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedDepartment('');
                setSelectedAgent('');
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Search Filter */}
          <div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <input
                type="text"
                id="search"
                placeholder="Search categories..."
                value={searchQuery}
                onChange={handleSearchChange}
                className="input-field !pl-9 !pr-8 !text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Department Filter */}
          <div>
            <select
              id="department-filter"
              value={selectedDepartment}
              onChange={handleDepartmentChange}
              className="input-field !text-xs"
            >
              <option value="">All Departments</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          {/* Agent Filter */}
          <div>
            <select
              id="agent-filter"
              value={selectedAgent}
              onChange={handleAgentChange}
              className="input-field !text-xs"
            >
              <option value="">All Agents</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Filters */}
        {(searchQuery || selectedDepartment || selectedAgent) && (
          <div className="mt-3.5 flex flex-wrap gap-2">
            {searchQuery && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
                Search: {searchQuery}
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="ml-0.5 inline-flex items-center justify-center h-4 w-4 rounded-full text-slate-500 hover:bg-slate-200 dark:hover:bg-zinc-700"
                >
                  <span className="sr-only">Remove filter</span>
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
            {selectedDepartment && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
                Department: {departments.find(d => String(d.id) === String(selectedDepartment))?.name}
                <button
                  type="button"
                  onClick={() => setSelectedDepartment('')}
                  className="ml-0.5 inline-flex items-center justify-center h-4 w-4 rounded-full text-slate-500 hover:bg-slate-200 dark:hover:bg-zinc-700"
                >
                  <span className="sr-only">Remove filter</span>
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
            {selectedAgent && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
                Agent: {agents.find(a => String(a.id) === String(selectedAgent))?.name}
                <button
                  type="button"
                  onClick={() => setSelectedAgent('')}
                  className="ml-0.5 inline-flex items-center justify-center h-4 w-4 rounded-full text-slate-500 hover:bg-slate-200 dark:hover:bg-zinc-700"
                >
                  <span className="sr-only">Remove filter</span>
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200/80 dark:divide-zinc-800">
            <thead className="bg-slate-50/80 dark:bg-zinc-950/60">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Name
                </th>
                <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Description
                </th>
                <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  TAT
                </th>
                <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Department
                </th>
                <th scope="col" className="px-6 py-3 text-left text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Agents
                </th>
                <th scope="col" className="px-6 py-3 text-right text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-zinc-900 divide-y divide-slate-100 dark:divide-zinc-800">
              {filteredCategories.length > 0 ? (
                filteredCategories.map((category) => (
                  <tr key={category.id} className="dialer-row hover:bg-slate-50/80 dark:hover:bg-zinc-800/40">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100">{category.name}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-xs text-slate-500 dark:text-zinc-400">{category.description || '—'}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-xs text-slate-600 dark:text-zinc-300 tabular-nums">
                        {category.tat_minutes >= 60
                          ? `${category.tat_minutes} mins (${Number((category.tat_minutes / 60).toFixed(1))}h)`
                          : `${category.tat_minutes} mins`}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-xs text-slate-600 dark:text-zinc-300">
                        {departments.find(d => d.id === category.department_id)?.name || 'Unknown'}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {category.users && category.users.length > 0 ? (
                          category.users.map((user) => (
                            <span
                              key={user.id}
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                              title={user.email}
                            >
                              {user.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400">No agents assigned</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(category)}
                          className="btn-black !px-2.5 !py-1 text-[11px]"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(category.id)}
                          className="btn-danger !px-2.5 !py-1 text-[11px]"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="px-6 py-10 text-center text-xs text-slate-400">
                    No categories found matching your filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedCategory ? 'Edit Category' : 'Add Category'}
      >
        <CategoryForm
          category={selectedCategory}
          onSubmit={handleSubmit}
          onCancel={() => setIsModalOpen(false)}
        />
      </Modal>
    </div>
  );
};

export default CategoriesPage;
