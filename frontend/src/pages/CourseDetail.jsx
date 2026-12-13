import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    ArrowLeft,
    BookOpen,
    Clock3,
    ChevronDown,
    Star,
    Users,
    Play,
    Lock,
    CheckCircle2,
} from "lucide-react";
import api from "../services/api";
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

const formatDate = (isoString) => {
    if (!isoString) return "";
    return new Date(isoString).toLocaleDateString("vi-VN", {
        day: "numeric",
        month: "numeric",
        year: "numeric",
    });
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
            <button className="course-detail-back" type="button" onClick={goBack}>
                <ArrowLeft size={18} /> Quay lại danh sách
            </button>

            <div className="course-detail-hero">
                {course.thumbnail ? (
                    <img
                        src={course.thumbnail}
                        alt={course.title}
                        className="course-detail-thumbnail"
                        loading="lazy"
                    />
                ) : (
                    <div className="course-detail-thumbnail-placeholder">
                        <BookOpen size={48} aria-hidden="true" />
                    </div>
                )}
            </div>

            <div className="course-detail-content">
                <div className="course-detail-header">
                    <div className="course-detail-top">
                        <span className="course-detail-category">
                            {course.categoryId?.name || "Lập trình"}
                        </span>
                        {course.quiz && (
                            <span className="course-detail-badge">
                                <Star size={14} /> Có bài kiểm tra
                            </span>
                        )}
                    </div>
                    <h1 className="course-detail-title">{course.title}</h1>

                    <div className="course-detail-meta">
                        <span>{levelLabels[course.level] || "Mọi trình độ"}</span>
                        {course.duration && (
                            <span>
                                <Clock3 size={14} aria-hidden="true" /> {course.duration}
                            </span>
                        )}
                        <span className="course-detail-price">{formatPrice(course.price)}</span>
                        <span className="course-detail-students">
                            <Users size={15} aria-hidden="true" />
                            {course.studentCount || 0} học viên
                        </span>
                    </div>

                    <div className="course-detail-rating">
                        <div className="course-detail-rating-stars">
                            {ratingStars.map((type, i) => (
                                <span
                                    key={i}
                                    className={`course-detail-star ${type}`}
                                    aria-hidden="true"
                                >
                                    ★
                                </span>
                            ))}
                        </div>
                        <span className="course-detail-rating-value">
                            {course.reviews?.averageRating?.toFixed(1) || "0"}
                        </span>
                        <span className="course-detail-rating-count">
                            ({course.reviews?.totalReviews || 0} đánh giá)
                        </span>
                        <span className="course-detail-divider">•</span>
                        <span className="course-detail-students">
                            <Users size={14} aria-hidden="true" />
                            {course.studentCount || 0} học viên
                        </span>
                    </div>

                    <div className="course-detail-actions">
                        {course.enrollment?.isEnrolled ? (
                            course.enrollment.status === "completed" ? (
                                <button className="course-detail-btn course-detail-btn-success" disabled>
                                    <CheckCircle2 size={18} /> Đã hoàn thành
                                </button>
                            ) : (
                                <>
                                    <button className="course-detail-btn course-detail-btn-primary" onClick={() => navigate(`/courses/${id}/learn`)}>
                                        Vào học
                                    </button>
                                    {course.enrollment.progress > 0 && (
                                        <>
                                            <div className="course-detail-progress">
                                                <div
                                                    className="course-detail-progress-bar"
                                                    style={{ width: `${course.enrollment.progress}%` }}
                                                />
                                            </div>
                                            <span className="course-detail-progress-text">
                                                {course.enrollment.progress}% đã hoàn thành
                                            </span>
                                        </>
                                    )}
                                </>
                            )
                        ) : (
                            <>
                                <button className="course-detail-btn course-detail-btn-primary" onClick={() => navigate(`/courses/${id}/enroll`)}>
                                    Đăng ký học
                                </button>
                                {course.price > 0 && (
                                    <button className="course-detail-btn course-detail-btn-outline" onClick={() => navigate(`/courses/${id}/enroll`)}>
                                        Mua khóa học
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                </div>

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

                {/* Giảng viên */}
                <div className="course-detail-section">
                    <h3>Giảng viên</h3>
                    <div className="course-detail-instructor">
                        {course.instructor?.avatar ? (
                            <img
                                src={course.instructor.avatar}
                                alt={course.instructor?.fullName || "Giảng viên"}
                                className="course-detail-instructor-avatar"
                            />
                        ) : (
                            <div className="course-detail-instructor-avatar course-detail-instructor-avatar-default">
                                {course.instructor?.fullName?.charAt(0) || "G"}
                            </div>
                        )}
                        <div className="course-detail-instructor-info">
                            <h4 className="course-detail-instructor-name">
                                {course.instructor?.fullName || "Giảng viên"}
                            </h4>
                            <span className="course-detail-instructor-title">
                                {course.instructor?.isInstructor ? "Giảng viên" : "Tác giả khóa học"}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Đánh giá */}
                <div className="course-detail-section">
                    <div className="course-detail-reviews-header">
                        <h3>Đánh giá</h3>
                        <span className="course-detail-reviews-count">
                            ({course.reviews?.totalReviews || 0})
                        </span>
                    </div>
                    {course.reviews?.recentReviews && course.reviews.recentReviews.length > 0 ? (
                        <div className="course-detail-reviews-list">
                            {course.reviews.recentReviews.map((review) => (
                                <div key={review._id} className="course-detail-review-item">
                                    <div className="course-detail-review-header">
                                        <div className="course-detail-review-avatar">
                                            {review.user?.avatar ? (
                                                <img src={review.user.avatar} alt="" />
                                            ) : (
                                                <span className="course-detail-review-avatar-default">
                                                    {review.user?.fullName?.charAt(0) || "U"}
                                                </span>
                                            )}
                                        </div>
                                        <div className="course-detail-review-meta">
                                            <span className="course-detail-review-author">
                                                {review.user?.fullName || "Người dùng"}
                                            </span>
                                            <div className="course-detail-review-rating">
                                                {stars(review.rating).map((type, i) => (
                                                    <span
                                                        key={i}
                                                        className={`course-detail-star ${type}`}
                                                        aria-hidden="true"
                                                    >
                                                        ★
                                                    </span>
                                                ))}
                                            </div>
                                            <span className="course-detail-review-date">
                                                {formatDate(review.createdAt)}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="course-detail-review-comment">
                                        {review.comment}
                                    </p>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="course-detail-reviews-empty">
                            Chưa có đánh giá nào. Hãy là người đầu tiên đánh giá khóa học này.
                        </div>
                    )}
                </div>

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
                                <button className="course-detail-btn course-detail-btn-outline" onClick={() => navigate(`/courses/${id}/quiz`)}>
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

                {/* Nút đăng ký lại ở cuối trang */}
                {course.price > 0 && !course.enrollment?.isEnrolled && (
                    <div className="course-detail-section course-detail-footer-cta">
                        <button className="course-detail-btn course-detail-btn-primary course-detail-btn-wide" onClick={() => navigate(`/courses/${id}/enroll`)}>
                            Đăng ký học ngay
                        </button>
                    </div>
                )}
            </div>

            <div className="course-detail-footer">
                <Link to="/courses" className="course-detail-back-link">
                    <ArrowLeft size={16} /> Để lại cho các khóa học khác
                </Link>
            </div>
        </div>
    );
}

export default CourseDetail;
