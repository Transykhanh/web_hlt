import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { BookOpen, Check, ChevronLeft, ChevronRight, ImagePlus, LoaderCircle, Search, Trash2, X } from "lucide-react";
import api from "../services/api";
import "./AdminCourses.css";

const PAGE_SIZE = 10;
const statusLabels = { draft: "Bản nháp", pending: "Chờ duyệt", published: "Đã xuất bản", rejected: "Bị từ chối" };
const levelNames = { beginner: "Cơ bản", intermediate: "Trung cấp", advanced: "Nâng cao" };
const explainError = (error) => error.response?.data?.message || "Có lỗi xảy ra. Vui lòng thử lại.";

export default function AdminCourses() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [courses, setCourses] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const initialKeyword = searchParams.get("keyword") || "";
  const [keywordInput, setKeywordInput] = useState(initialKeyword);
  const [filters, setFilters] = useState({ keyword: initialKeyword, status: "", page: 1 });
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const keyword = searchParams.get("keyword") || "";
    setKeywordInput(keyword);
    setFilters((current) => current.keyword === keyword
      ? current
      : { ...current, keyword, page: 1 });
  }, [searchParams]);

  const loadCourses = useCallback(async () => {
    try {
      const { data } = await api.get("/api/admin/courses", { params: { ...filters, limit: PAGE_SIZE } });
      setCourses(data.data || []);
      setPagination(data.pagination || { page: filters.page, total: 0, totalPages: 0 });
      setPageError("");
    } catch (error) {
      setPageError(error.response?.status === 401
        ? "Bạn cần đăng nhập để truy cập quản lý khóa học."
        : error.response?.status === 403 ? "Tài khoản hiện tại không có quyền admin." : explainError(error));
    } finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { const timer = window.setTimeout(() => { void loadCourses(); }, 0); return () => window.clearTimeout(timer); }, [loadCourses]);
  useEffect(() => { if (!localStorage.getItem("token")) navigate("/login", { replace: true, state: { from: location } }); }, [location, navigate]);

  const toggleStatus = async (course) => {
    if (course.status === "pending") return;
    const status = course.status === "published" ? "draft" : "published";
    try {
      await api.patch(`/api/admin/courses/${course._id}/status`, { status });
      setNotice(status === "published" ? "Đã xuất bản khóa học." : "Đã chuyển khóa học về bản nháp.");
      await loadCourses();
    } catch (error) { setPageError(explainError(error)); }
  };

  const deleteCourse = async (course) => {
    if (!window.confirm(`Chuyển “${course.title}” vào thùng rác?`)) return;
    try {
      await api.delete(`/api/admin/courses/${course._id}`);
      setNotice("Đã chuyển khóa học vào thùng rác.");
      await loadCourses();
    } catch (error) { setPageError(explainError(error)); }
  };

  const search = (event) => { event.preventDefault(); setLoading(true); setFilters((current) => ({ ...current, keyword: keywordInput.trim(), page: 1 })); };
  const changeStatusFilter = (status) => { setLoading(true); setFilters((current) => ({ ...current, status, page: 1 })); };
  const changePage = (page) => { setLoading(true); setFilters((current) => ({ ...current, page })); };

  return <main className="admin-courses-page"><div className="admin-courses-shell">
    <header className="admin-courses-header"><div><p className="admin-kicker">KHU VỰC QUẢN TRỊ</p><h1>Quản lý khóa học</h1><p className="admin-subtitle">Đổi trạng thái hoặc xóa khóa học.</p></div><Link className="admin-secondary-button" to="/admin/courses/pending">Khóa chờ duyệt</Link></header>
    {notice && <div className="admin-notice" role="status"><Check size={17}/>{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={16}/></button></div>}
    {pageError && <div className="admin-alert" role="alert">{pageError}</div>}
    <section className="admin-course-panel"><div className="admin-course-toolbar">
      <form className="admin-course-search" onSubmit={search}><Search size={18}/><input value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Tìm theo tên khóa học" aria-label="Tìm khóa học"/><button type="submit">Tìm</button></form>
      <label className="admin-status-filter"><span>Trạng thái</span><select value={filters.status} onChange={(event) => changeStatusFilter(event.target.value)}><option value="">Tất cả</option><option value="draft">Bản nháp</option><option value="pending">Chờ duyệt</option><option value="published">Đã xuất bản</option><option value="rejected">Bị từ chối</option></select></label>
      <span className="admin-course-count">{pagination.total} khóa học</span>
    </div>
    {loading ? <div className="admin-loading"><LoaderCircle size={22} className="admin-spin"/>Đang tải danh sách...</div> : courses.length === 0 ? <div className="admin-empty"><BookOpen size={30}/><strong>Chưa có khóa học phù hợp</strong><span>Thử đổi từ khóa tìm kiếm hoặc bộ lọc.</span></div> : <div className="admin-table-wrap"><table className="admin-course-table"><thead><tr><th>Khóa học</th><th>Giảng viên</th><th>Danh mục</th><th>Trình độ</th><th>Học phí</th><th>Trạng thái</th><th className="admin-actions-heading">Thao tác</th></tr></thead><tbody>
      {courses.map((course) => <tr key={course._id}><td><div className="admin-course-identity">{course.thumbnail ? <img src={course.thumbnail} alt=""/> : <span className="admin-thumb-empty"><ImagePlus size={18}/></span>}<span><strong>{course.title}</strong>{course.hasPendingChanges && <small className="admin-course-review-flag">Có bài học mới cần xem xét</small>}<small>{course.duration || "Chưa có thời lượng"}</small></span></div></td><td>{course.instructor?.fullName || "—"}</td><td>{course.categoryId?.name || "—"}</td><td>{levelNames[course.level] || course.level}</td><td>{course.price ? `${new Intl.NumberFormat("vi-VN").format(course.price)} ₫` : "Miễn phí"}</td><td><button className={`admin-status-pill ${course.status}`} type="button" disabled={course.status === "pending"} onClick={() => toggleStatus(course)} title={course.status === "pending" ? "Duyệt tại trang khóa chờ duyệt" : "Nhấn để đổi trạng thái"}>{statusLabels[course.status] || course.status}</button></td><td><div className="admin-row-actions"><button type="button" className="is-danger" onClick={() => deleteCourse(course)} aria-label={`Xóa ${course.title}`} title="Xóa"><Trash2 size={17}/></button></div></td></tr>)}
    </tbody></table></div>}
    {pagination.totalPages > 1 && <div className="admin-pagination"><button type="button" disabled={filters.page <= 1} onClick={() => changePage(filters.page - 1)}><ChevronLeft size={17}/> Trước</button><span>Trang {filters.page} / {pagination.totalPages}</span><button type="button" disabled={filters.page >= pagination.totalPages} onClick={() => changePage(filters.page + 1)}>Tiếp <ChevronRight size={17}/></button></div>}
    </section></div></main>;
}
