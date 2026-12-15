import { useCallback, useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Edit3, LoaderCircle, Search, ShieldCheck, ShieldOff, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../services/api";
import "./AdminUsers.css";

const describeError = (error) => error.response?.data?.message || "Không thể hoàn tất thao tác. Vui lòng thử lại.";
const dateLabel = (value) => value ? new Date(value).toLocaleString("vi-VN") : "Chưa đăng nhập";

export default function AdminUsers() {
  const navigate = useNavigate();
  const location = useLocation();
  const [users, setUsers] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({ search: "", role: "", isInstructor: "", status: "", page: 1 });
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true); setProblem("");
    try {
      const { data } = await api.get("/api/admin/users", { params: { ...filters, limit: 15 } });
      setUsers(data.data || []); setPagination(data.pagination || { page: 1, total: 0, totalPages: 1 });
    } catch (error) {
      if (error.response?.status === 401) setProblem("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.");
      else if (error.response?.status === 403) setProblem("Tài khoản hiện tại không có quyền admin.");
      else setProblem(describeError(error));
    } finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);
  useEffect(() => { if (!localStorage.getItem("token")) navigate("/login", { replace: true, state: { from: location } }); }, [location, navigate]);

  const changeFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value, page: 1 }));
  const search = (event) => { event.preventDefault(); changeFilter("search", searchInput.trim()); };

  const patchUser = async (user, changes) => {
    setProblem(""); setNotice("");
    try {
      const { data } = await api.patch(`/api/admin/users/${user._id}`, changes);
      setUsers((current) => current.map((item) => item._id === user._id ? data.data : item));
      setNotice("Đã cập nhật tài khoản.");
      return data.data;
    } catch (error) { setProblem(describeError(error)); return null; }
  };

  const toggleLock = async (user) => {
    const updated = await patchUser(user, { status: user.status === "active" ? "locked" : "active" });
    if (updated) setNotice(user.status === "active" ? "Đã khóa tài khoản." : "Đã mở khóa tài khoản.");
  };

  const saveEdit = async (event) => {
    event.preventDefault(); setSaving(true);
    const updated = await patchUser(editing, { fullName: editing.fullName, role: editing.role, isInstructor: editing.isInstructor });
    setSaving(false);
    if (updated) setEditing(null);
  };

  return <div className="admin-users-page"><div className="admin-users-shell">
    <header className="admin-users-heading"><div><p className="admin-users-kicker">KHU VỰC QUẢN TRỊ</p><h1>Quản lý tài khoản</h1><p>Tra cứu tài khoản và cập nhật quyền truy cập.</p></div><div className="admin-users-total"><strong>{pagination.total}</strong><span>tài khoản</span></div></header>
    {notice && <div className="admin-users-notice" role="status"><Check size={16}/>{notice}<button onClick={() => setNotice("")} aria-label="Đóng"><X size={15}/></button></div>}
    {problem && <div className="admin-users-error" role="alert">{problem}</div>}
    <section className="admin-users-panel"><div className="admin-users-toolbar">
      <form className="admin-users-search" onSubmit={search}><Search size={17}/><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Tìm họ tên hoặc email" aria-label="Tìm họ tên hoặc email"/><button type="submit">Tìm</button></form>
      <label><span>Vai trò</span><select value={filters.role} onChange={(event) => changeFilter("role", event.target.value)}><option value="">Tất cả</option><option value="admin">Admin</option><option value="student">Student</option></select></label>
      <label><span>Giảng viên</span><select value={filters.isInstructor} onChange={(event) => changeFilter("isInstructor", event.target.value)}><option value="">Tất cả</option><option value="true">Có</option><option value="false">Không</option></select></label>
      <label><span>Trạng thái</span><select value={filters.status} onChange={(event) => changeFilter("status", event.target.value)}><option value="">Tất cả</option><option value="active">Hoạt động</option><option value="locked">Bị khóa</option><option value="banned">Vô hiệu hóa</option><option value="inactive">Không hoạt động</option></select></label>
    </div>
    {loading ? <div className="admin-users-loading"><LoaderCircle size={22} className="admin-users-spin"/>Đang tải danh sách...</div> : users.length === 0 ? <div className="admin-users-empty">Không tìm thấy tài khoản phù hợp.</div> : <div className="admin-users-table-wrap"><table className="admin-users-table"><thead><tr><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>Đăng nhập cuối</th><th>Thao tác</th></tr></thead><tbody>
      {users.map((user) => <tr key={user._id}><td><strong>{user.fullName}</strong></td><td>{user.email}</td><td><span className={`admin-users-role ${user.role}`}>{user.role === "admin" ? "Admin" : "Student"}</span>{user.isInstructor && <span className="admin-users-instructor"><ShieldCheck size={13}/>Giảng viên</span>}</td><td><span className={`admin-users-status ${user.status === "active" ? "active" : "locked"}`}>{user.status === "active" ? "Hoạt động" : "Bị khóa"}</span></td><td>{dateLabel(user.lastLoginAt)}</td><td><div className="admin-users-actions"><button type="button" onClick={() => setEditing({ ...user })} aria-label={`Sửa ${user.fullName}`} title="Chỉnh sửa"><Edit3 size={16}/></button><button type="button" className={user.status === "active" ? "lock" : "unlock"} onClick={() => void toggleLock(user)} title={user.status === "active" ? "Khóa tài khoản" : "Mở khóa tài khoản"}>{user.status === "active" ? <ShieldOff size={16}/> : <ShieldCheck size={16}/>}<span>{user.status === "active" ? "Khóa" : "Mở khóa"}</span></button></div></td></tr>)}
    </tbody></table></div>}
    {pagination.totalPages > 1 && <div className="admin-users-pagination"><button disabled={filters.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}><ChevronLeft size={16}/>Trước</button><span>Trang {filters.page} / {pagination.totalPages}</span><button disabled={filters.page >= pagination.totalPages} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Tiếp<ChevronRight size={16}/></button></div>}
    </section>
  </div>
  {editing && <div className="admin-users-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(null); }}><section className="admin-users-modal" role="dialog" aria-modal="true" aria-labelledby="admin-users-modal-title"><header><div><h2 id="admin-users-modal-title">Chỉnh sửa tài khoản</h2><p>{editing.email}</p></div><button type="button" onClick={() => setEditing(null)} aria-label="Đóng"><X size={20}/></button></header><form onSubmit={saveEdit}><label>Họ tên<input required value={editing.fullName} onChange={(event) => setEditing((current) => ({ ...current, fullName: event.target.value }))}/></label><label>Vai trò<select value={editing.role} onChange={(event) => setEditing((current) => ({ ...current, role: event.target.value }))}><option value="student">Student</option><option value="admin">Admin</option></select></label><label className="admin-users-checkbox"><input type="checkbox" checked={Boolean(editing.isInstructor)} onChange={(event) => setEditing((current) => ({ ...current, isInstructor: event.target.checked }))}/> Có quyền giảng viên</label><footer><button type="button" className="cancel" onClick={() => setEditing(null)}>Hủy</button><button type="submit" disabled={saving}>{saving ? "Đang lưu..." : "Lưu thay đổi"}</button></footer></form></section></div>}
  </div>;
}
