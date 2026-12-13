import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
    BookOpen, Check, ChevronLeft, ChevronRight, ImagePlus, LoaderCircle,
    Pencil, Plus, Search, Trash2, UploadCloud, X,
} from "lucide-react";
import api from "../services/api";
import "./AdminCourses.css";

const PAGE_SIZE = 10;
const emptyForm = {
    title: "",
    description: "",
    categoryId: "",
    instructorId: "",
    price: "0",
    level: "beginner",
    duration: "",
    status: "draft",
    thumbnail: "",
    learningOutcomes: "",
    requirements: "",
};

const levelNames = { beginner: "Cơ bản", intermediate: "Trung cấp", advanced: "Nâng cao" };
const splitLines = (value) => value.split("\n").map((line) => line.trim()).filter(Boolean);
const explainError = (error) => error.response?.data?.message || "Có lỗi xảy ra. Vui lòng thử lại.";

function AdminCourses() {
    const navigate = useNavigate();
    const location = useLocation();
    const [courses, setCourses] = useState([]);
    const [categories, setCategories] = useState([]);
    const [instructors, setInstructors] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
    const [keywordInput, setKeywordInput] = useState("");
    const [filters, setFilters] = useState({ keyword: "", status: "", page: 1 });
    const [loading, setLoading] = useState(true);
    const [pageError, setPageError] = useState("");
    const [formError, setFormError] = useState("");
    const [notice, setNotice] = useState("");
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [preview, setPreview] = useState("");
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);

    const loadCourses = useCallback(async () => {
        try {
            const { data } = await api.get("/api/admin/courses", {
                params: { page: filters.page, limit: PAGE_SIZE, keyword: filters.keyword, status: filters.status },
            });
            setCourses(data.data || []);
            setPagination(data.pagination || { page: filters.page, total: 0, totalPages: 0 });
        } catch (error) {
            setPageError(error.response?.status === 401
                ? "Bạn cần đăng nhập để truy cập quản lý khóa học."
                : error.response?.status === 403
                    ? "Tài khoản hiện tại không có quyền Admin."
                    : explainError(error));
        } finally {
            setLoading(false);
        }
    }, [filters]);

    useEffect(() => {
        const timer = window.setTimeout(() => { void loadCourses(); }, 0);
        return () => window.clearTimeout(timer);
    }, [loadCourses]);

    useEffect(() => {
        if (!localStorage.getItem("token")) {
            navigate("/login", { replace: true, state: { from: location } });
        }
    }, [location, navigate]);

    useEffect(() => {
        api.get("/api/admin/categories")
            .then(({ data }) => setCategories(data.data || []))
            .catch(() => setCategories([]));
        api.get("/api/admin/instructors")
            .then(({ data }) => setInstructors(data.data || []))
            .catch(() => setInstructors([]));
    }, []);

    const openCreate = () => {
        setEditing(null);
        setForm({
            ...emptyForm,
            categoryId: categories[0]?._id || "",
            instructorId: instructors[0]?._id || "",
        });
        setPreview("");
        setFormError("");
        setEditing(true);
    };

    const openEdit = (course) => {
        setForm({
            title: course.title || "",
            description: course.description || "",
            categoryId: course.categoryId?._id || course.categoryId || "",
            instructorId: course.instructor?._id || course.instructorId?._id || "",
            price: String(course.price ?? 0),
            level: course.level || "beginner",
            duration: course.duration || "",
            status: course.status || "draft",
            thumbnail: course.thumbnail || "",
            learningOutcomes: (course.learningOutcomes || []).join("\n"),
            requirements: (course.requirements || []).join("\n"),
        });
        setPreview(course.thumbnail || "");
        setFormError("");
        setEditing(course);
    };

    const closeForm = () => {
        if (saving || uploading) return;
        setEditing(null);
        setPreview("");
        setFormError("");
    };

    const handleImage = async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            setFormError("Vui lòng chọn tệp ảnh.");
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setFormError("Ảnh không được vượt quá 5 MB.");
            return;
        }

        setFormError("");
        setUploading(true);
        const temporaryPreview = URL.createObjectURL(file);
        setPreview(temporaryPreview);
        try {
            const image = new FormData();
            image.append("image", file);
            const { data } = await api.post("/api/upload/course-thumbnail", image, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            setForm((current) => ({ ...current, thumbnail: data.url }));
            setPreview(data.url);
            URL.revokeObjectURL(temporaryPreview);
        } catch (error) {
            const details = error.response?.data?.details;
            setFormError(details ? `${error.response.data.message}: ${details}` : explainError(error));
            setPreview(form.thumbnail || "");
            URL.revokeObjectURL(temporaryPreview);
        } finally {
            setUploading(false);
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setFormError("");
        setSaving(true);
        const payload = {
            title: form.title.trim(),
            description: form.description.trim(),
            categoryId: form.categoryId,
            instructorId: form.instructorId,
            price: Number(form.price),
            level: form.level,
            duration: form.duration.trim(),
            status: form.status,
            thumbnail: form.thumbnail,
            learningOutcomes: splitLines(form.learningOutcomes),
            requirements: splitLines(form.requirements),
        };

        try {
            if (editing?._id) {
                await api.put(`/api/admin/courses/${editing._id}`, payload);
                setNotice("Đã cập nhật khóa học.");
            } else {
                await api.post("/api/admin/courses", payload);
                setNotice("Đã tạo khóa học.");
                setFilters((current) => ({ ...current, page: 1 }));
            }
            setEditing(null);
            await loadCourses();
        } catch (error) {
            setFormError(explainError(error));
        } finally {
            setSaving(false);
        }
    };

    const toggleStatus = async (course) => {
        const status = course.status === "published" ? "draft" : "published";
        try {
            await api.patch(`/api/admin/courses/${course._id}/status`, { status });
            setNotice(status === "published" ? "Đã xuất bản khóa học." : "Đã chuyển khóa học về bản nháp.");
            await loadCourses();
        } catch (error) {
            setPageError(explainError(error));
        }
    };

    const deleteCourse = async (course) => {
        if (!window.confirm(`Chuyển “${course.title}” vào thùng rác?`)) return;
        try {
            await api.delete(`/api/admin/courses/${course._id}`);
            setNotice("Đã chuyển khóa học vào thùng rác.");
            await loadCourses();
        } catch (error) {
            setPageError(explainError(error));
        }
    };

    const search = (event) => {
        event.preventDefault();
        setLoading(true);
        setPageError("");
        setFilters((current) => ({ ...current, keyword: keywordInput.trim(), page: 1 }));
    };

    const changeStatusFilter = (status) => {
        setLoading(true);
        setPageError("");
        setFilters((current) => ({ ...current, status, page: 1 }));
    };

    const changePage = (page) => {
        setLoading(true);
        setPageError("");
        setFilters((current) => ({ ...current, page }));
    };

    return (
        <main className="admin-courses-page">
            <div className="admin-courses-shell">
                <header className="admin-courses-header">
                    <div>
                        <p className="admin-kicker">KHU VỰC QUẢN TRỊ</p>
                        <h1>Quản lý khóa học</h1>
                        <p className="admin-subtitle">Tạo, cập nhật và xuất bản nội dung khóa học.</p>
                    </div>
                    <button className="admin-primary-button" type="button" onClick={openCreate}>
                        <Plus size={18} /> <span>Thêm khóa học</span>
                    </button>
                </header>

                {notice && <div className="admin-notice" role="status"><Check size={17} />{notice}<button onClick={() => setNotice("")} aria-label="Đóng thông báo"><X size={16} /></button></div>}
                {pageError && <div className="admin-alert" role="alert">{pageError}</div>}

                <section className="admin-course-panel">
                    <div className="admin-course-toolbar">
                        <form className="admin-course-search" onSubmit={search}>
                            <Search size={18} />
                            <input value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Tìm theo tên khóa học" aria-label="Tìm khóa học" />
                            <button type="submit">Tìm</button>
                        </form>
                        <label className="admin-status-filter">
                            <span>Trạng thái</span>
                            <select value={filters.status} onChange={(event) => changeStatusFilter(event.target.value)}>
                                <option value="">Tất cả</option>
                                <option value="draft">Bản nháp</option>
                                <option value="published">Đã xuất bản</option>
                            </select>
                        </label>
                        <span className="admin-course-count">{pagination.total} khóa học</span>
                    </div>

                    {loading ? (
                        <div className="admin-loading"><LoaderCircle size={22} className="admin-spin" />Đang tải danh sách...</div>
                    ) : courses.length === 0 ? (
                        <div className="admin-empty"><BookOpen size={30} /><strong>Chưa có khóa học phù hợp</strong><span>Thử đổi từ khóa tìm kiếm hoặc thêm khóa học mới.</span></div>
                    ) : (
                        <div className="admin-table-wrap">
                            <table className="admin-course-table">
                                <thead><tr><th>Khóa học</th><th>Giảng viên</th><th>Danh mục</th><th>Trình độ</th><th>Học phí</th><th>Trạng thái</th><th className="admin-actions-heading">Thao tác</th></tr></thead>
                                <tbody>
                                    {courses.map((course) => (
                                        <tr key={course._id}>
                                            <td>
                                                <div className="admin-course-identity">
                                                    {course.thumbnail ? <img src={course.thumbnail} alt="" /> : <span className="admin-thumb-empty"><ImagePlus size={18} /></span>}
                                                    <span><strong>{course.title}</strong><small>{course.duration || "Chưa có thời lượng"}</small></span>
                                                </div>
                                            </td>
                                            <td>{course.instructor?.fullName || "—"}</td>
                                            <td>{course.categoryId?.name || "—"}</td>
                                            <td>{levelNames[course.level] || course.level}</td>
                                            <td>{course.price ? new Intl.NumberFormat("vi-VN").format(course.price) + " ₫" : "Miễn phí"}</td>
                                            <td><button className={`admin-status-pill ${course.status}`} type="button" onClick={() => toggleStatus(course)} title="Nhấn để đổi trạng thái">{course.status === "published" ? "Đã xuất bản" : "Bản nháp"}</button></td>
                                            <td>
                                                <div className="admin-row-actions">
                                                    <button type="button" onClick={() => openEdit(course)} aria-label={`Sửa ${course.title}`} title="Sửa"><Pencil size={17} /></button>
                                                    <button type="button" className="is-danger" onClick={() => deleteCourse(course)} aria-label={`Xóa ${course.title}`} title="Xóa"><Trash2 size={17} /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {pagination.totalPages > 1 && (
                        <div className="admin-pagination">
                            <button type="button" disabled={filters.page <= 1} onClick={() => changePage(filters.page - 1)}><ChevronLeft size={17} /> Trước</button>
                            <span>Trang {filters.page} / {pagination.totalPages}</span>
                            <button type="button" disabled={filters.page >= pagination.totalPages} onClick={() => changePage(filters.page + 1)}>Tiếp <ChevronRight size={17} /></button>
                        </div>
                    )}
                </section>
            </div>

            {editing !== null && (
                <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}>
                    <section className="admin-course-modal" role="dialog" aria-modal="true" aria-labelledby="admin-course-form-title">
                        <header className="admin-modal-header">
                            <div><p className="admin-kicker">THÔNG TIN NỘI DUNG</p><h2 id="admin-course-form-title">{editing?._id ? "Cập nhật khóa học" : "Thêm khóa học"}</h2></div>
                            <button type="button" className="admin-icon-button" onClick={closeForm} aria-label="Đóng" disabled={saving || uploading}><X size={20} /></button>
                        </header>

                        <form className="admin-course-form" onSubmit={handleSubmit}>
                            <div className="admin-form-grid">
                                <label className="admin-field admin-field-wide"><span>Tên khóa học <b>*</b></span><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required maxLength={160} /></label>
                                <label className="admin-field"><span>Danh mục <b>*</b></span><select value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })} required disabled={!categories.length}><option value="">{categories.length ? "Chọn danh mục" : "Chưa có danh mục hoạt động"}</option>{categories.map((category) => <option value={category._id} key={category._id}>{category.name}</option>)}</select></label>
                                <label className="admin-field"><span>Giảng viên <b>*</b></span><select value={form.instructorId} onChange={(event) => setForm({ ...form, instructorId: event.target.value })} required disabled={!instructors.length}><option value="">{instructors.length ? "Chọn giảng viên" : "Chưa có giảng viên"}</option>{instructors.map((instructor) => <option value={instructor._id} key={instructor._id}>{instructor.fullName}</option>)}</select></label>
                                <label className="admin-field"><span>Trình độ</span><select value={form.level} onChange={(event) => setForm({ ...form, level: event.target.value })}><option value="beginner">Cơ bản</option><option value="intermediate">Trung cấp</option><option value="advanced">Nâng cao</option></select></label>
                                <label className="admin-field"><span>Học phí (₫)</span><input type="number" min="0" step="1000" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} required /></label>
                                <label className="admin-field"><span>Thời lượng</span><input value={form.duration} onChange={(event) => setForm({ ...form, duration: event.target.value })} placeholder="Ví dụ: 12 giờ" /></label>
                                <label className="admin-field"><span>Trạng thái</span><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="draft">Bản nháp</option><option value="published">Xuất bản</option></select></label>
                                <label className="admin-field admin-field-wide"><span>Mô tả</span><textarea rows="3" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>

                                <div className="admin-field admin-field-wide">
                                    <span>Ảnh khóa học</span>
                                    <div className="admin-image-control">
                                        <div className="admin-image-preview">{preview ? <img src={preview} alt="Xem trước ảnh khóa học" /> : <ImagePlus size={28} />}</div>
                                        <div className="admin-image-actions">
                                            <label className={`admin-upload-button${uploading ? " is-disabled" : ""}`}>
                                                {uploading ? <LoaderCircle size={17} className="admin-spin" /> : <UploadCloud size={17} />}
                                                {uploading ? "Đang tải ảnh lên..." : "Chọn và tải ảnh lên"}
                                                <input type="file" accept="image/*" onChange={handleImage} disabled={uploading} />
                                            </label>
                                            <small>Ảnh JPG, PNG hoặc WebP; tối đa 5 MB. Ảnh được lưu trên Cloudinary.</small>
                                            {form.thumbnail && <button type="button" className="admin-remove-image" onClick={() => { setForm({ ...form, thumbnail: "" }); setPreview(""); }}>Gỡ ảnh</button>}
                                        </div>
                                    </div>
                                </div>

                                <label className="admin-field admin-field-wide"><span>Kết quả học tập <small>(mỗi dòng một mục)</small></span><textarea rows="3" value={form.learningOutcomes} onChange={(event) => setForm({ ...form, learningOutcomes: event.target.value })} /></label>
                                <label className="admin-field admin-field-wide"><span>Yêu cầu đầu vào <small>(mỗi dòng một mục)</small></span><textarea rows="2" value={form.requirements} onChange={(event) => setForm({ ...form, requirements: event.target.value })} /></label>
                            </div>

                            {formError && <div className="admin-alert" role="alert">{formError}</div>}
                            <footer className="admin-form-footer">
                                <button type="button" className="admin-secondary-button" onClick={closeForm} disabled={saving || uploading}>Hủy</button>
                                <button type="submit" className="admin-primary-button" disabled={saving || uploading || !categories.length || !instructors.length}>
                                    {saving ? <LoaderCircle size={17} className="admin-spin" /> : <Check size={17} />}
                                    {saving ? "Đang lưu..." : "Lưu khóa học"}
                                </button>
                            </footer>
                        </form>
                    </section>
                </div>
            )}
        </main>
    );
}

export default AdminCourses;
