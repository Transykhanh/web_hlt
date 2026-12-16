import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import api from "../services/api";
import "./ReviewSection.css";

const formatDate = (value) => value
  ? new Date(value).toLocaleDateString("vi-VN", { year: "numeric", month: "long", day: "numeric" })
  : "";

export default function ReviewSection({ courseId, reviews: courseReviews, canReview, myReview, onReviewChange }) {
  const token = Boolean(localStorage.getItem("token"));
  const [reviews, setReviews] = useState(courseReviews?.recentReviews || []);
  const [summary, setSummary] = useState({
    averageRating: courseReviews?.averageRating || 0,
    totalReviews: courseReviews?.totalReviews || 0,
  });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [myRating, setMyRating] = useState(myReview?.status === "visible" ? myReview : null);
  const [rating, setRating] = useState(myReview?.rating || 5);
  const [comment, setComment] = useState(myReview?.comment || "");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/api/reviews/course/${courseId}`, { params: { page, limit: 6 } });
      setReviews(data.data || []);
      setSummary(data.summary || { averageRating: 0, totalReviews: 0 });
      const nextTotalPages = data.pagination?.totalPages || 1;
      setTotalPages(nextTotalPages);
      setError("");
      if (page > nextTotalPages) setPage(nextTotalPages);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Không thể tải đánh giá khóa học.");
    } finally {
      setLoading(false);
    }
  }, [courseId, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadReviews(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadReviews]);

  const openForm = () => {
    setRating(myRating?.rating || 5);
    setComment(myRating?.comment || "");
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const submitReview = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.post("/api/reviews", { courseId, rating, comment });
      setMyRating(data.data);
      setShowForm(false);
      setNotice("Đánh giá của bạn đã được lưu.");
      await loadReviews();
      onReviewChange?.();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Không thể lưu đánh giá.");
    } finally {
      setSaving(false);
    }
  };

  const deleteReview = async () => {
    if (!myRating || !window.confirm("Bạn muốn xóa đánh giá này?")) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.delete(`/api/reviews/${myRating._id}`);
      setMyRating(null);
      setShowForm(false);
      setNotice("Đánh giá đã được gỡ khỏi khóa học.");
      await loadReviews();
      onReviewChange?.();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Không thể xóa đánh giá.");
    } finally {
      setSaving(false);
    }
  };

  return <section className="course-review-section" aria-labelledby="course-review-title">
    <header className="course-review-heading">
      <div><h3 id="course-review-title">Đánh giá khóa học</h3><p>Chia sẻ trải nghiệm học tập của bạn.</p></div>
      <div className="course-review-summary" aria-label={`Điểm trung bình ${summary.averageRating} trên 5`}>
        <strong>{Number(summary.averageRating || 0).toFixed(1)}</strong>
        <div>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={16} fill={index < Math.round(summary.averageRating || 0) ? "currentColor" : "none"}/>)}</div>
        <span>{summary.totalReviews} đánh giá</span>
      </div>
    </header>

    {error && <div className="course-review-message is-error" role="alert">{error}</div>}
    {notice && <div className="course-review-message is-success" role="status">{notice}</div>}

    {!token && <div className="course-review-gate"><p>Đăng nhập và đăng ký khóa học để viết đánh giá.</p><Link to={`/login?redirect=${encodeURIComponent(`/courses/${courseId}`)}`}>Đăng nhập để đánh giá</Link></div>}
    {token && !canReview && <div className="course-review-gate"><p>Bạn cần đăng ký khóa học trước khi đánh giá.</p><span>Đánh giá chỉ dành cho học viên đang học hoặc đã hoàn thành khóa học.</span></div>}

    {token && canReview && !myRating && !showForm && <div className="course-review-cta">
      <span>Bạn đã đăng ký khóa học này. Hãy chia sẻ cảm nhận của mình.</span>
      <button type="button" onClick={openForm}>Viết đánh giá</button>
    </div>}

    {myRating && !showForm && <article className="course-review-own">
      <header><b>Đánh giá của bạn</b><div>
        {canReview && <button type="button" onClick={openForm}>Sửa</button>}
        <button type="button" onClick={deleteReview} disabled={saving}>Xóa</button>
      </div></header>
      <div className="course-review-stars">{Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill={index < myRating.rating ? "currentColor" : "none"}/>)}</div>
      {myRating.comment && <p>{myRating.comment}</p>}
    </article>}

    {showForm && <form className="course-review-form" onSubmit={submitReview}>
      <h4>{myRating ? "Sửa đánh giá" : "Viết đánh giá"}</h4>
      <fieldset disabled={saving}>
        <legend>Chọn số sao</legend>
        <div className="course-review-rating-picker">{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" className={value <= rating ? "is-selected" : ""} onClick={() => setRating(value)} aria-label={`${value} sao`} aria-pressed={rating === value}><Star size={27} fill={value <= rating ? "currentColor" : "none"}/></button>)}<span>{rating} / 5</span></div>
        <label htmlFor={`course-review-comment-${courseId}`}>Nhận xét <span>(không bắt buộc)</span></label>
        <textarea id={`course-review-comment-${courseId}`} value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} rows={4} placeholder="Chia sẻ điều bạn thấy hữu ích trong khóa học..." />
      </fieldset>
      <div className="course-review-form-footer"><small>{comment.length}/1000 ký tự</small><div><button type="button" className="is-secondary" onClick={() => setShowForm(false)} disabled={saving}>Hủy</button><button type="submit" disabled={saving}>{saving ? "Đang lưu..." : "Lưu đánh giá"}</button></div></div>
    </form>}

    <div className="course-review-list" aria-live="polite">
      {loading && <p className="course-review-empty">Đang tải đánh giá...</p>}
      {!loading && reviews.length === 0 && <p className="course-review-empty">Chưa có đánh giá nào cho khóa học này.</p>}
      {!loading && reviews.map((review) => <article className="course-review-item" key={review._id}>
        <div className="course-review-avatar">{review.userId?.avatar ? <img src={review.userId.avatar} alt=""/> : <span>{review.userId?.fullName?.charAt(0) || "H"}</span>}</div>
        <div className="course-review-item-body"><header><b>{review.userId?.fullName || "Học viên"}</b><time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time></header>
          <div className="course-review-stars" aria-label={`${review.rating} trên 5 sao`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={15} fill={index < review.rating ? "currentColor" : "none"}/>)}</div>
          {review.comment && <p>{review.comment}</p>}
        </div>
      </article>)}
    </div>
    {totalPages > 1 && <nav className="course-review-pagination" aria-label="Trang đánh giá">
      <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading} aria-label="Trang trước"><ChevronLeft size={17}/></button>
      <span>Trang {page} / {totalPages}</span>
      <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages || loading} aria-label="Trang sau"><ChevronRight size={17}/></button>
    </nav>}
  </section>;
}
