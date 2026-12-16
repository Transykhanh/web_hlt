import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, LoaderCircle, LockKeyhole, Plus, Search, ShieldCheck, ShieldOff, Star, Trash2, UserRound, X } from "lucide-react";
import api from "../services/api";
import AvatarUpload from "../components/AvatarUpload";
import "./AdminUsers.css";

const emptyForm = { fullName: "", email: "", password: "", avatar: "", role: "student", bio: "" };
const errorText = (error) => error.response?.data?.message || "Không thể hoàn tất thao tác.";
const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : "Chưa đăng nhập";
const statusLabel = (status) => ({ active: "Đang hoạt động", locked: "Đã khóa", banned: "Vô hiệu hóa", inactive: "Không hoạt động" }[status] || status);
const getCurrentUserId = () => {
  try {
    const payload = localStorage.getItem("token")?.split(".")[1];
    if (!payload) return "";
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="))).id || "";
  } catch { return ""; }
};

function UserAvatar({ user }) {
  return <span className="admin-user-avatar"><span>{user.fullName?.slice(0, 1) || <UserRound size={20}/>}</span>{user.avatar && <img src={user.avatar} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }}/>}</span>;
}

function UserForm({ initial, creating, saving, onClose, onSubmit }) {
  const [form, setForm] = useState(initial || emptyForm);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  return <div className="admin-user-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="admin-user-dialog" role="dialog" aria-modal="true" aria-labelledby="user-form-title">
      <header><div><span>{creating ? "TẠO TÀI KHOẢN" : "CHỈNH SỬA THÔNG TIN"}</span><h2 id="user-form-title">{creating ? "Tạo tài khoản mới" : "Sửa tài khoản"}</h2></div><button type="button" onClick={onClose} aria-label="Đóng"><X size={19}/></button></header>
      <form onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
        <label>Họ và tên<input required maxLength="100" value={form.fullName} onChange={(event) => set("fullName", event.target.value)}/></label>
        <label>Email<input required type="email" value={form.email} onChange={(event) => set("email", event.target.value)}/></label>
        {creating && <label>Mật khẩu tạm thời<input required type="password" minLength="6" value={form.password} onChange={(event) => set("password", event.target.value)} autoComplete="new-password"/></label>}
        <AvatarUpload value={form.avatar || ""} onChange={(avatar) => set("avatar", avatar)} />
        {creating && <label>Loại tài khoản<select value={form.role} onChange={(event) => set("role", event.target.value)}><option value="student">Học viên</option><option value="instructor">Giảng viên</option><option value="admin">Admin</option></select></label>}
        {creating && form.role === "instructor" && <label>Giới thiệu giảng viên<textarea rows="4" value={form.bio} onChange={(event) => set("bio", event.target.value)} placeholder="Giới thiệu ngắn về giảng viên"/></label>}
        <footer><button type="button" className="secondary" onClick={onClose}>Hủy</button><button type="submit" disabled={saving}>{saving ? "Đang lưu..." : creating ? "Tạo tài khoản" : "Lưu thay đổi"}</button></footer>
      </form>
    </section>
  </div>;
}

function UserDetails({ user, loading, onClose, onEdit, onReset, temporaryPassword, onClearPassword }) {
  if (loading) return <div className="admin-user-overlay"><section className="admin-user-dialog admin-user-detail-loading"><LoaderCircle className="admin-users-spin"/>Đang tải chi tiết...</section></div>;
  if (!user) return null;
  const stats = user.stats || {};
  return <div className="admin-user-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="admin-user-dialog admin-user-detail" role="dialog" aria-modal="true" aria-labelledby="user-detail-title">
      <header><div><span>CHI TIẾT TÀI KHOẢN</span><h2 id="user-detail-title">Thông tin người dùng</h2></div><button type="button" onClick={onClose} aria-label="Đóng"><X size={19}/></button></header>
      {temporaryPassword && <div className="admin-user-temp-password"><b>Mật khẩu tạm thời</b><code>{temporaryPassword}</code><button onClick={onClearPassword}>Sao chép</button></div>}
      <div className="admin-user-detail-identity"><UserAvatar user={user}/><div><h3>{user.fullName}</h3><p>{user.email}</p><div><span className={`admin-user-badge ${user.role}`}>{user.role === "admin" ? "Admin" : user.isInstructor ? "Giảng viên" : "Học viên"}</span><span className={`admin-user-status ${user.status}`}>{statusLabel(user.status)}</span></div></div></div>
      <dl className="admin-user-facts"><div><dt>Vai trò</dt><dd>{user.role === "admin" ? "Admin" : "Học viên"}</dd></div><div><dt>Quyền giảng viên</dt><dd>{user.isInstructor ? "Có" : "Không"}</dd></div><div><dt>Ngày đăng ký</dt><dd>{formatDate(user.createdAt)}</dd></div><div><dt>Đăng nhập gần nhất</dt><dd>{formatDate(user.lastLoginAt)}</dd></div></dl>
      {user.role === "student" && <section className="admin-user-stats"><h3>Thống kê học tập</h3><div><span><b>{stats.enrolledCourses || 0}</b> khóa đã đăng ký</span><span><b>{stats.completedCourses || 0}</b> khóa hoàn thành</span><span><b>{stats.completedLessons || 0}</b> bài đã học</span><span><b>{stats.purchasedOrders || 0}</b> đơn đã mua</span></div></section>}
      {user.isInstructor && <section className="admin-user-stats"><h3>Thống kê giảng dạy</h3><div><span><b>{stats.teachingCourses || 0}</b> khóa đang dạy</span><span><b>{stats.totalStudents || 0}</b> học viên</span><span><b>{Number(stats.averageRating || 0).toFixed(1)} <Star size={13} fill="currentColor"/></b> điểm đánh giá</span></div></section>}
      <section className="admin-user-activity"><h3>Lịch sử gần đây</h3>
        {user.activity?.orders?.length > 0 && <div><b>Đơn hàng</b>{user.activity.orders.slice(0, 5).map((item) => <p key={item._id}>{item.courseId?.title || item.orderCode} <small>{item.status} · {formatDate(item.createdAt)}</small></p>)}</div>}
        {user.activity?.enrollments?.length > 0 && <div><b>Khóa học đã đăng ký</b>{user.activity.enrollments.slice(0, 5).map((item) => <p key={item._id}>{item.courseId?.title || "Khóa học"} <small>{item.status} · {formatDate(item.enrolledAt)}</small></p>)}</div>}
        {user.activity?.reviews?.length > 0 && <div><b>Đánh giá</b>{user.activity.reviews.slice(0, 5).map((item) => <p key={item._id}>{item.courseId?.title || "Khóa học"} · {item.rating}/5 <small>{item.comment || "Không có nhận xét"}</small></p>)}</div>}
        {user.activity?.courses?.length > 0 && <div><b>Khóa học đang dạy</b>{user.activity.courses.map((item) => <p key={item._id}>{item.title} <small>{item.status} · {item.studentCount || 0} học viên</small></p>)}</div>}
        {!user.activity?.orders?.length && !user.activity?.enrollments?.length && !user.activity?.reviews?.length && !user.activity?.courses?.length && <p className="admin-user-no-activity">Chưa có hoạt động để hiển thị.</p>}
      </section>
      <footer className="admin-user-detail-actions"><button type="button" className="secondary" onClick={onClose}><ArrowLeft size={15}/>Đóng</button><button type="button" onClick={onReset}><LockKeyhole size={15}/>Reset mật khẩu</button><button type="button" onClick={onEdit}>Sửa thông tin</button></footer>
    </section>
  </div>;
}

export default function AdminUsers() {
  const navigate = useNavigate();
  const location = useLocation();
  const [users, setUsers] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({ keyword: "", role: "", status: "", page: 1 });
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(null);
  const [detailId, setDetailId] = useState("");
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [currentAdminId] = useState(getCurrentUserId);

  const loadUsers = useCallback(async () => {
    setLoading(true); setProblem("");
    try {
      const { data } = await api.get("/api/admin/users", { params: { ...filters, limit: 12 } });
      setUsers(data.data || []); setPagination(data.pagination || { page: 1, total: 0, totalPages: 1 });
    } catch (error) {
      if (error.response?.status === 401) setProblem("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.");
      else if (error.response?.status === 403) setProblem("Tài khoản hiện tại không có quyền admin.");
      else setProblem(errorText(error));
    } finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);
  useEffect(() => { if (!localStorage.getItem("token")) navigate("/login", { replace: true, state: { from: location } }); }, [location, navigate]);

  const changeFilter = (changes) => setFilters((current) => ({ ...current, ...changes, page: 1 }));
  const submitSearch = (event) => { event.preventDefault(); changeFilter({ keyword: searchInput.trim() }); };

  const showDetail = async (userId) => {
    setDetailId(userId); setDetail(null); setDetailLoading(true); setTemporaryPassword("");
    try { const { data } = await api.get(`/api/admin/users/${userId}`); setDetail(data.data); }
    catch (error) { setProblem(errorText(error)); setDetailId(""); }
    finally { setDetailLoading(false); }
  };

  const refreshDetail = async (userId = detailId) => {
    if (!userId) return;
    const { data } = await api.get(`/api/admin/users/${userId}`);
    setDetail(data.data);
  };

  const saveUser = async (values) => {
    setSaving(true); setProblem("");
    try {
      if (form.creating) await api.post("/api/admin/users", values);
      else await api.put(`/api/admin/users/${form.user._id}`, { fullName: values.fullName, email: values.email, avatar: values.avatar });
      setForm(null); setNotice(form.creating ? "Đã tạo tài khoản mới." : "Đã cập nhật thông tin tài khoản.");
      await loadUsers();
      if (!form.creating && detailId) await refreshDetail(form.user._id);
    } catch (error) { setProblem(errorText(error)); }
    finally { setSaving(false); }
  };

  const toggleLock = async (user) => {
    setProblem(""); setNotice("");
    try {
      const action = user.status === "active" ? "lock" : "unlock";
      await api.post(`/api/admin/users/${user._id}/${action}`);
      setNotice(action === "lock" ? `Đã khóa tài khoản ${user.fullName}.` : `Đã mở khóa tài khoản ${user.fullName}.`);
      await loadUsers();
      if (detailId === user._id) await refreshDetail(user._id);
    } catch (error) { setProblem(errorText(error)); }
  };

  const toggleInstructor = async (user) => {
    const action = user.isInstructor ? "revoke-instructor" : "grant-instructor";
    const prompt = user.isInstructor ? "Thu hồi quyền giảng viên? Các khóa học và hồ sơ hiện có vẫn được giữ." : "Cấp quyền giảng viên cho tài khoản này?";
    if (!window.confirm(prompt)) return;
    try {
      await api.post(`/api/admin/users/${user._id}/${action}`);
      setNotice(user.isInstructor ? "Đã thu hồi quyền giảng viên." : "Đã cấp quyền giảng viên.");
      await loadUsers();
      if (detailId === user._id) await refreshDetail(user._id);
    } catch (error) { setProblem(errorText(error)); }
  };

  const resetPassword = async (user) => {
    if (!window.confirm(`Tạo mật khẩu tạm thời mới cho ${user.fullName}?`)) return;
    try {
      const { data } = await api.post(`/api/admin/users/${user._id}/reset-password`);
      setTemporaryPassword(data.temporaryPassword);
      if (detailId !== user._id) await showDetail(user._id);
      else await refreshDetail(user._id);
      setNotice("Đã tạo mật khẩu tạm thời. Hãy sao chép và gửi cho người dùng an toàn.");
    } catch (error) { setProblem(errorText(error)); }
  };

  const deleteUser = async (user) => {
    if (!window.confirm(`Xóa mềm tài khoản ${user.fullName}? Dữ liệu khóa học, đơn hàng và đánh giá sẽ được giữ nguyên.`)) return;
    try {
      await api.delete(`/api/admin/users/${user._id}`);
      setNotice("Đã xóa mềm tài khoản; dữ liệu liên quan được giữ nguyên.");
      if (detailId === user._id) { setDetailId(""); setDetail(null); }
      await loadUsers();
    } catch (error) { setProblem(errorText(error)); }
  };

  const roleTabs = [["", "Tất cả"], ["admin", "Admin"], ["instructor", "Giảng viên"], ["student", "Học viên"]];
  return <main className="admin-users-page"><div className="admin-users-shell">
    <header className="admin-users-heading"><div><p className="admin-users-kicker">KHU VỰC QUẢN TRỊ</p><h1>Quản lý tài khoản</h1><p>Tìm kiếm, cấp quyền và theo dõi hoạt động của người dùng.</p></div><button className="admin-users-create" onClick={() => setForm({ creating: true })}><Plus size={17}/>Tạo tài khoản</button></header>
    {notice && <div className="admin-users-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Đóng"><X size={15}/></button></div>}
    {problem && <div className="admin-users-error" role="alert">{problem}<button onClick={() => setProblem("")} aria-label="Đóng"><X size={15}/></button></div>}
    <section className="admin-users-panel">
      <nav className="admin-users-filters" aria-label="Lọc tài khoản">
        {roleTabs.map(([role, label]) => <button key={role || "all"} className={filters.role === role && filters.status === "" ? "active" : ""} onClick={() => changeFilter({ role, status: "" })}>{label}</button>)}
        <span className="admin-users-filter-divider"/>
        <button className={filters.status === "active" ? "active" : ""} onClick={() => changeFilter({ role: "", status: filters.status === "active" ? "" : "active" })}>Đang hoạt động</button>
        <button className={filters.status === "locked" ? "active locked-tab" : ""} onClick={() => changeFilter({ role: "", status: filters.status === "locked" ? "" : "locked" })}><LockKeyhole size={14}/>Đã khóa</button>
        <span className="admin-users-total">{pagination.total} tài khoản</span>
      </nav>
      <form className="admin-users-search" onSubmit={submitSearch}><Search size={17}/><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Tìm theo tên hoặc email..." aria-label="Tìm theo tên hoặc email"/><button type="submit">Tìm kiếm</button></form>
      {loading ? <div className="admin-users-state"><LoaderCircle size={22} className="admin-users-spin"/>Đang tải danh sách tài khoản...</div> : users.length === 0 ? <div className="admin-users-state"><UserRound size={25}/><b>Không tìm thấy tài khoản</b><span>Thử đổi bộ lọc hoặc từ khóa tìm kiếm.</span></div> : <div className="admin-user-list">
        {users.map((user) => <article className="admin-user-card" key={user._id}>
          <UserAvatar user={user}/><div className="admin-user-main"><div className="admin-user-name-line"><h2>{user.fullName}</h2><span className={`admin-user-badge ${user.role}`}>{user.role === "admin" ? "Admin" : user.isInstructor ? "Giảng viên" : "Học viên"}</span><span className={`admin-user-status ${user.status}`}>{statusLabel(user.status)}</span></div><p>{user.email}</p><div className="admin-user-meta"><span>Đăng nhập: {formatDate(user.lastLoginAt)}</span>{user.role === "student" && <span>{user.stats?.enrolledCourses || 0} khóa · {user.stats?.completedLessons || 0} bài học</span>}{user.isInstructor && <span>{user.stats?.teachingCourses || 0} khóa · {user.stats?.totalStudents || 0} học viên · ★ {Number(user.stats?.averageRating || 0).toFixed(1)}</span>}</div></div>
          <div className="admin-user-actions"><button className="detail-action" onClick={() => void showDetail(user._id)}>Chi tiết</button><button onClick={() => setForm({ creating: false, user })}>Sửa</button>{user.role === "student" && <button className="instructor-action" onClick={() => void toggleInstructor(user)}>{user.isInstructor ? "Thu hồi GV" : "Cấp quyền GV"}</button>}{user._id !== currentAdminId && <><button className={user.status === "active" ? "lock-action" : "unlock-action"} onClick={() => void toggleLock(user)}>{user.status === "active" ? <><ShieldOff size={14}/>Khóa</> : <><ShieldCheck size={14}/>Mở khóa</>}</button><button className="delete-action" title="Xóa mềm" onClick={() => void deleteUser(user)}><Trash2 size={14}/></button></>}</div>
        </article>)}
      </div>}
      {pagination.totalPages > 1 && <footer className="admin-users-pagination"><span>Trang {filters.page} / {pagination.totalPages}</span><div><button disabled={filters.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}><ChevronLeft size={16}/>Trước</button><button disabled={filters.page >= pagination.totalPages} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Tiếp<ChevronRight size={16}/></button></div></footer>}
    </section>
  </div>
  {form && <UserForm key={form.user?._id || "create"} initial={form.user ? { fullName: form.user.fullName, email: form.user.email, avatar: form.user.avatar || "" } : emptyForm} creating={form.creating} saving={saving} onClose={() => setForm(null)} onSubmit={saveUser}/>}
  {detailId && <UserDetails user={detail} loading={detailLoading} onClose={() => { setDetailId(""); setDetail(null); setTemporaryPassword(""); }} onEdit={() => { setForm({ creating: false, user: detail }); setDetailId(""); }} onReset={() => detail && void resetPassword(detail)} temporaryPassword={temporaryPassword} onClearPassword={async () => { try { await navigator.clipboard.writeText(temporaryPassword); setNotice("Đã sao chép mật khẩu tạm thời."); } catch { setNotice("Hãy chọn và sao chép mật khẩu tạm thời."); } }}/>}
  </main>;
}
