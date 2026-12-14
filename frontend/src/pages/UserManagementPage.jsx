import { useEffect, useState } from 'react';
import { CheckCircle2, Search, ShieldOff, UserCheck } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import { adminAPI } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ErrorBanner, LoadingSpinner } from '../components/UI';
import { formatDate } from '../utils/constants';

export default function UserManagementPage() {
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await adminAPI.users({
        role: roleFilter !== 'all' ? roleFilter : undefined,
        account_status: statusFilter !== 'all' ? statusFilter : undefined,
        search: search || undefined,
      });
      setUsers(data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load user accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(loadUsers, 200);
    return () => clearTimeout(timer);
  }, [roleFilter, statusFilter, search]);

  const handleStatusChange = async (userId, newStatus) => {
    try {
      const { data } = await adminAPI.updateUserStatus(userId, newStatus);
      setUsers((prev) => prev.map((u) => (u.id === userId ? data : u)));
      addToast(`Updated ${data.name}'s account status to ${newStatus}.`, 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not update account status.', 'error');
    }
  };

  const statusStyles = {
    active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    deactivated: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <DashboardLayout title="User Management">
      <div className="space-y-6">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="all">All Roles</option>
            <option value="student">Students</option>
            <option value="teacher">Teachers</option>
            <option value="admin">Admins</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending Approval</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </div>

        <ErrorBanner message={error} onRetry={loadUsers} />

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          {loading ? (
            <LoadingSpinner label="Loading accounts..." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200/80">
                  <tr className="text-left text-xs text-slate-500">
                    <th className="py-3.5 px-5 font-semibold">User</th>
                    <th className="py-3.5 px-5 font-semibold">Role</th>
                    <th className="py-3.5 px-5 font-semibold">Status</th>
                    <th className="py-3.5 px-5 font-semibold">Joined</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3.5 px-5 capitalize font-medium text-slate-700">{u.role}</td>
                      <td className="py-3.5 px-5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold border capitalize ${
                            statusStyles[u.account_status] || ''
                          }`}
                        >
                          {u.account_status}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-xs text-slate-500">
                        {formatDate(u.created_at)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex gap-2">
                          {u.account_status === 'pending' && (
                            <button
                              onClick={() => handleStatusChange(u.id, 'active')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              <UserCheck className="w-3.5 h-3.5" /> Approve
                            </button>
                          )}
                          {u.account_status === 'deactivated' && (
                            <button
                              onClick={() => handleStatusChange(u.id, 'active')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Activate
                            </button>
                          )}
                          {u.account_status === 'active' && u.role !== 'admin' && (
                            <button
                              onClick={() => handleStatusChange(u.id, 'deactivated')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100"
                            >
                              <ShieldOff className="w-3.5 h-3.5" /> Deactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
