import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Clock3, Search, Users } from "lucide-react";
import api from "../services/api";
import "./Courses.css";

const PAGE_SIZE = 9;

const levelLabels = {
    beginner: "Cơ bản",
    intermediate: "Trung cấp",
    advanced: "Nâng cao",
};

const formatPrice = (price) => {
    if (!price) return "Miễn phí";
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND",
        maximumFractionDigits: 0,
    }).format(price);
};

function Courses() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [keyword, setKeyword] = useState(searchParams.get("keyword") || "");
    const [courses, setCourses] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const page = Math.max(Number(searchParams.get("page")) || 1, 1);
    const level = searchParams.get("level") || "";
    const free = searchParams.get("free") || "";

    const loadCourses = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const params = { page, limit: PAGE_SIZE };
            const query = searchParams.get("keyword")?.trim();
            if (query) params.keyword = query;
            if (level) params.level = level;
            if (free) params.free = free;

            const response = await api.get("/api/courses", { params });
            setCourses(Array.isArray(response.data?.data) ? response.data.data : []);
            setPagination(response.data?.pagination || { page, total: 0, totalPages: 0 });
        } catch (err) {
            setCourses([]);
            setError(err.response?.data?.message || "Không thể tải danh sách khóa học. Vui lòng thử lại.");
        } finally {
            setLoading(false);
        }
    }, [page, level, free, searchParams]);

    useEffect(() => {
        const timer = window.setTimeout(() => { void loadCourses(); }, 0);
        return () => window.clearTimeout(timer);
    }, [loadCourses]);

    const updateFilters = (updates) => {
        const next = new URLSearchParams(searchParams);
        Object.entries(updates).forEach(([key, value]) => {
            if (value) next.set(key, value);
            else next.delete(key);
        });
        next.delete("page");
        setSearchParams(next);
    };

    const handleSearch = (event) => {
        event.preventDefault();
        updateFilters({ keyword: keyword.trim() });
    };

    const goToPage = (nextPage) => {
        const next = new URLSearchParams(searchParams);
        if (nextPage > 1) next.set("page", String(nextPage));
        else next.delete("page");
        setSearchParams(next);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    return (
        <div className="courses-page">
            <header className="courses-nav">
                <Link className="courses-brand" to="/" aria-label="Học Code, trang chủ">
                    &lt;học_code<span>/</span>&gt;
                </Link>
                <nav className="courses-nav-links" aria-label="Điều hướng chính">
                    <Link to="/">Trang chủ</Link>
                    <Link className="is-active" to="/courses" aria-current="page">Khóa học</Link>
                </nav>
                <Link className="courses-login-link" to="/login">Đăng nhập</Link>
            </header>

            <main className="courses-content">
                <section className="courses-heading">
                    <p className="courses-eyebrow">HỌC THEO LỘ TRÌNH CỦA BẠN</p>
                    <h1>Khám phá khóa học</h1>
                    <p className="courses-intro">Chọn một kỹ năng mới và bắt đầu xây dựng điều gì đó thú vị.</p>
                </section>

                <section className="courses-toolbar" aria-label="Tìm và lọc khóa học">
                    <form className="courses-search" onSubmit={handleSearch} role="search">
                        <Search size={19} aria-hidden="true" />
                        <input
                            type="search"
                            value={keyword}
                            onChange={(event) => setKeyword(event.target.value)}
                            placeholder="Tìm khóa học..."
                            aria-label="Tìm khóa học"
                        />
                        <button type="submit">Tìm kiếm</button>
                    </form>
                    <div className="courses-filters">
                        <label className="visually-hidden" htmlFor="course-level">Trình độ</label>
                        <select id="course-level" value={level} onChange={(event) => updateFilters({ level: event.target.value })}>
                            <option value="">Mọi trình độ</option>
                            <option value="beginner">Cơ bản</option>
                            <option value="intermediate">Trung cấp</option>
                            <option value="advanced">Nâng cao</option>
                        </select>
                        <label className="visually-hidden" htmlFor="course-price">Học phí</label>
                        <select id="course-price" value={free} onChange={(event) => updateFilters({ free: event.target.value })}>
                            <option value="">Mọi học phí</option>
                            <option value="true">Miễn phí</option>
                            <option value="false">Có phí</option>
                        </select>
                    </div>
                </section>

                <div className="courses-results-line" aria-live="polite">
                    {!loading && !error && <span>{pagination.total} khóa học</span>}
                    {(level || free || searchParams.get("keyword")) && (
                        <button className="courses-clear" type="button" onClick={() => {
                            setKeyword("");
                            setSearchParams({});
                        }}>Xóa bộ lọc</button>
                    )}
                </div>

                {loading ? (
                    <div className="course-grid" aria-label="Đang tải khóa học" aria-busy="true">
                        {Array.from({ length: 6 }, (_, index) => <div className="course-skeleton" key={index} />)}
                    </div>
                ) : error ? (
                    <div className="courses-message courses-error" role="alert">
                        <h2>Chưa tải được khóa học</h2>
                        <p>{error}</p>
                        <button type="button" onClick={loadCourses}>Thử lại</button>
                    </div>
                ) : courses.length === 0 ? (
                    <div className="courses-message">
                        <BookOpen size={30} aria-hidden="true" />
                        <h2>Chưa tìm thấy khóa học phù hợp</h2>
                        <p>Thử đổi từ khóa hoặc điều chỉnh bộ lọc nhé.</p>
                    </div>
                ) : (
                    <div className="course-grid">
                        {courses.map((course) => (
                            <Link to={`/courses/${course._id}`} key={course._id || course.slug}>
                                <article className="course-card">
                                <div className="course-thumbnail">
                                    {course.thumbnail ? (
                                        <img src={course.thumbnail} alt="" loading="lazy" />
                                    ) : (
                                        <div className="course-thumbnail-placeholder"><BookOpen size={34} aria-hidden="true" /></div>
                                    )}
                                    <span className="course-category">{course.categoryId?.name || "Lập trình"}</span>
                                </div>
                                <div className="course-card-body">
                                    <div className="course-card-meta">
                                        <span>{levelLabels[course.level] || "Mọi trình độ"}</span>
                                        {course.duration && <span><Clock3 size={14} aria-hidden="true" />{course.duration}</span>}
                                    </div>
                                    <h2>{course.title}</h2>
                                    {course.instructor?.fullName && (
                                        <p className="course-instructor-name">Giảng viên: {course.instructor.fullName}</p>
                                    )}
                                    <div className="course-card-bottom">
                                        <span className={`course-price${course.price ? "" : " is-free"}`}>{formatPrice(course.price)}</span>
                                        <span className="course-students"><Users size={15} aria-hidden="true" />{course.studentCount || 0}</span>
                                    </div>
                                </div>
                            </article>
                            </Link>
                        ))}
                    </div>
                )}

                {!loading && !error && pagination.totalPages > 1 && (
                    <nav className="courses-pagination" aria-label="Phân trang khóa học">
                        <button type="button" onClick={() => goToPage(page - 1)} disabled={page <= 1} aria-label="Trang trước">
                            <ArrowLeft size={17} /> <span>Trước</span>
                        </button>
                        <span>Trang {page} / {pagination.totalPages}</span>
                        <button type="button" onClick={() => goToPage(page + 1)} disabled={page >= pagination.totalPages} aria-label="Trang sau">
                            <span>Tiếp</span> <ArrowRight size={17} />
                        </button>
                    </nav>
                )}
            </main>
            <footer className="courses-footer">© {new Date().getFullYear()} học_code. Học một chút mỗi ngày.</footer>
        </div>
    );
}

export default Courses;
