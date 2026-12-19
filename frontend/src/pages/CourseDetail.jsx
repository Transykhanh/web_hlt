import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft,
    BookOpen,
    Clock3,
    ChevronDown,
    Star,
    Users,
    Play,
    Lock,
} from "lucide-react";
import api from "../services/api";
import EnrollButton from "../components/EnrollButton";
import ReviewSection from "../components/ReviewSection";
import "./CourseDetail.css";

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

const stars = (rating) => {
    const full = Math.floor(rating);
    const half = rating % 1 >= 0.5;
    const result = [];
    for (let i = 1; i <= 5; i++) {
        if (i <= full) result.push("full");
        else if (i === full + 1 && half) result.push("half");
        else result.push("empty");
    }
    return result;
};

function InstructorAvatar({ src, name }) {
    const [failed, setFailed] = useState(false);
    const initial = name?.trim()?.charAt(0)?.toUpperCase() || "G";
    return src && !failed
        ? <img src={src} alt={name || "Giảng viên"} className="course-detail-instructor-avatar" onError={() => setFailed(true)} />
        : <div className="course-detail-instructor-avatar course-detail-instructor-avatar-default" aria-label={name || "Giảng viên"}>{initial}</div>;
}

function CourseDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [course, setCourse] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [openChapters, setOpenChapters] = useState(new Set());

    const toggleChapter = (chapterId) => {
        const next = new Set(openChapters);
        if (next.has(chapterId)) next.delete(chapterId);
        else next.add(chapterId);
        setOpenChapters(next);
    };

    const loadCourse = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        setError("");
        try {
            const response = await api.get(`/api/courses/${id}`);
            setCourse(response.data?.data || null);
        } catch (err) {
            setError(err.response?.data?.message || "Không thể tải chi tiết khóa học.");
            setCourse(null);
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        loadCourse();
    }, [loadCourse]);

    const goBack = () => {
        navigate(-1);
    };

    const totalLessons = course?.chapters?.reduce(
        (sum, ch) => sum + (ch.lessons?.length || 0),
        0
    ) || 0;

    const ratingStars = course?.reviews ? stars(course.reviews.averageRating) : [];

    if (loading) {
        return (
            <div className="course-detail-page">
                <div className="course-detail-loading">Đang tải chi tiết khóa học...</div>
            </div>
        );
    }

    if (error || !course) {
        return (
            <div className="course-detail-page course-detail-error">
                <button className="course-detail-back" type="button" onClick={goBack}>
                    <ArrowLeft size={18} /> Quay lại
                </button>
                <div className="course-detail-message">
                    <BookOpen size={40} aria-hidden="true" />
                    <h2>Không tải được khóa học</h2>
                    <p>{error || "Không tìm thấy khóa học."}</p>
                    <button className="course-detail-retry" type="button" onClick={loadCourse}>
                        Thử lại
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="course-detail-page">
          <div className="course-detail-shell">
            <button className="course-detail-back" type="button" onClick={goBack}>
                <ArrowLeft size={18} /> Quay lại danh sách
            </button>

            <div className="course-detail-hero-wrap"><div className="course-detail-hero">
                {course.thumbnail ? (
                    <img
                        src={course.thumbnail}
                        alt={course.title}
                        onError={(event) => { event.currentTarget.style.display = "none"; }}
                        className="course-detail-thumbnail"
                        loading="lazy"
                    />
                ) : (
                    <div className="course-detail-thumbnail-placeholder">
                        <BookOpen size={48} aria-hidden="true" />
                    </div>
                )}
              <div className="course-detail-hero-content">
                <div className="course-detail-top"><span className="course-detail-category">{course.categoryId?.name || "Lập trình"}</span>{course.quiz && <span className="course-detail-badge"><Star size={13}/> Có bài kiểm tra</span>}</div>
                <h1 className="course-detail-title">{course.title}</h1>
                <div className="course-detail-rating"><div className="course-detail-rating-stars">{ratingStars.map((type, i) => <span key={i} className={`course-detail-star ${type}`} aria-hidden="true">★</span>)}</div><strong className="course-detail-rating-value">{course.reviews?.averageRating?.toFixed(1) || "0"}</strong><span className="course-detail-rating-count">({course.reviews?.totalReviews || 0} đánh giá)</span><span className="course-detail-divider">·</span><span className="course-detail-students"><Users size={14}/>{course.studentCount || 0} học viên</span></div>
              </div>
            </div></div>

            <div className="course-detail-grid"><main className="course-detail-main">

                {course.description && (
                    <div className="course-detail-section">
                        <h3>Mô tả</h3>
                        <p className="course-detail-description">
                            {course.description}
                        </p>
                    </div>
                )}

                {(course.learningOutcomes && course.learningOutcomes.length > 0) && (
                    <div className="course-detail-section">
                        <h3>Kết quả học được</h3>
                        <ul className="course-detail-list">
                            {course.learningOutcomes.map((item, index) => (
                                <li key={index}>{item}</li>
                            ))}
                        </ul>
                    </div>
                )}

                {(course.requirements && course.requirements.length > 0) && (
                    <div className="course-detail-section">
                        <h3>Yêu cầu đầu vào</h3>
                        <ul className="course-detail-list">
                            {course.requirements.map((item, index) => (
                                <li key={index}>{item}</li>
                            ))}
                        </ul>
                    </div>
                )}

                {/* Nội dung khóa học - Chương & Bài học */}
                <div className="course-detail-section">
                    <h3>Nội dung khóa học</h3>
                    <p className="course-detail-content-summary">
                        {course.chapters.length} chương • {totalLessons} bài học
                    </p>
                    <div className="course-detail-chapters">
                        {course.chapters.map((chapter) => {
                            const isOpen = openChapters.has(chapter._id);
                            const chapterLessons = chapter.lessons || [];
                            return (
                                <div
                                    key={chapter._id}
                                    className="course-detail-chapter"
                                >
                                    <button
                                        type="button"
                                        className="course-detail-chapter-header"
                                        onClick={() => toggleChapter(chapter._id)}
                                        aria-expanded={isOpen}
                                    >
                                        <ChevronDown
                                            size={14}
                                            className={`course-detail-chapter-arrow ${isOpen ? "open" : ""}`}
                                        />
                                        <span className="course-detail-chapter-title">
                                            {chapter.title}
                                        </span>
                                        <span className="course-detail-chapter-count">
                                            {chapterLessons.length} bài
                                        </span>
                                    </button>
                                    {isOpen && (
                                        <div className="course-detail-chapter-body">
                                            <ul className="course-detail-lesson-list">
                                                {chapterLessons.map((lesson) => (
                                                    <li key={lesson._id} className="course-detail-lesson-item">
                                                        <div className="course-detail-lesson-content">
                                                            <span className="course-detail-lesson-number">
                                                                {lesson.order}
                                                            </span>
                                                            <span className="course-detail-lesson-title">
                                                                {lesson.title}
                                                            </span>
                                                            {lesson.isPreview && (
                                                                <span className="course-detail-lesson-preview">
                                                                    <Play size={12} /> Học thử
                                                                </span>
                                                            )}
                                                            {!lesson.isPreview && course.enrollment?.isEnrolled !== true && (
                                                                <span className="course-detail-lesson-lock">
                                                                    <Lock size={12} />
                                                                </span>
                                                            )}
                                                        </div>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
                <ReviewSection
                    key={id}
                    courseId={id}
                    reviews={course.reviews}
                    canReview={course.canReview}
                    myReview={course.myReview}
                    onReviewChange={loadCourse}
                />

                {/* Quiz */}
                {course.quiz && (
                    <div className="course-detail-section">
                        <h3>Bài kiểm tra cuối khóa</h3>
                        <div className="course-detail-quiz-card">
                            <div className="course-detail-quiz-info">
                                <span className="course-detail-quiz-title">{course.quiz.title}</span>
                                <p className="course-detail-quiz-desc">{course.quiz.description}</p>
                                <div className="course-detail-quiz-meta">
                                    <span>
                                        <Clock3 size={14} aria-hidden="true" />
                                        {course.quiz.timeLimit} phút
                                    </span>
                                    <span>Điểm đạt: {course.quiz.passScore}%</span>
                                    <span>Tối đa {course.quiz.maxAttempts} lần làm</span>
                                </div>
                            </div>
                            {course.enrollment?.isEnrolled ? (
                                <button className="course-detail-btn course-detail-btn-outline" onClick={() => navigate(`/learn/${id}/quiz/${course.quiz._id}`)}>
                                    Làm bài kiểm tra
                                </button>
                            ) : (
                                <button className="course-detail-btn course-detail-btn-outline" disabled>
                                    Đăng ký học để làm bài kiểm tra
                                </button>
                            )}
                        </div>
                    </div>
                )}

              </main>
              <aside className="course-detail-sidebar">
                <section className="course-detail-sidebar-card course-detail-purchase"><span className="course-detail-price">{formatPrice(course.price)}</span><EnrollButton course={course}/><div className="course-detail-purchase-note"><BookOpen size={15}/> Truy cập nội dung khóa học sau khi đăng ký</div></section>
                <section className="course-detail-sidebar-card"><h3>Giảng viên</h3><div className="course-detail-instructor"><InstructorAvatar key={course.instructor?.avatar || course.instructor?.fullName} src={course.instructor?.avatar} name={course.instructor?.fullName}/><div className="course-detail-instructor-info"><h4 className="course-detail-instructor-name">{course.instructor?.fullName || "Giảng viên"}</h4><span className="course-detail-instructor-title">{course.instructor?.isInstructor ? "Giảng viên" : "Tác giả khóa học"}</span></div></div>{course.instructor?.bio && <p className="course-detail-instructor-bio">{course.instructor.bio}</p>}</section>
                <section className="course-detail-sidebar-card course-detail-facts"><h3>Thông tin khóa học</h3><div><span>Trình độ</span><b>{levelLabels[course.level] || "Mọi trình độ"}</b></div><div><span>Thời lượng</span><b>{course.duration || "Chưa cập nhật"}</b></div><div><span>Bài học</span><b>{totalLessons}</b></div><div><span>Chương</span><b>{course.chapters?.length || 0}</b></div><div><span>Học viên</span><b>{course.studentCount || 0}</b></div></section>
              </aside>
            </div>
          </div>
        </div>
    );
}

export default CourseDetail;
