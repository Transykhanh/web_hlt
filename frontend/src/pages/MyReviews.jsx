import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookOpen, MessageSquareText, Star } from "lucide-react";
import api from "../services/api";
import "./MyReviews.css";

const dateLabel = (value) => value ? new Date(value).toLocaleDateString("vi-VN", { year: "numeric", month: "long", day: "numeric" }) : "";

export default function MyReviews() {
  const navigate = useNavigate();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/api/reviews/me").then(({ data }) => setReviews(data.data || []))
      .catch((requestError) => {
        if (requestError.response?.status === 401) navigate(`/login?redirect=${encodeURIComponent("/my-reviews")}`, { replace: true });
        else setError(requestError.response?.data?.message || "Không thể tải đánh giá của bạn.");
      })
      .finally(() => setLoading(false));
  }, [navigate]);

  return <main className="my-reviews-page"><div className="my-reviews-shell">
    <header className="my-reviews-heading"><span className="my-reviews-icon"><MessageSquareText size={21}/></span><div><p>KHÔNG GIAN HỌC TẬP</p><h1>Đánh giá của tôi</h1><span>Xem lại những chia sẻ của bạn về các khóa học.</span></div><strong>{reviews.length}<small>đánh giá</small></strong></header>
    {error && <div className="my-reviews-error" role="alert">{error}<button onClick={() => window.location.reload()}>Thử lại</button></div>}
    {loading ? <div className="my-reviews-state">Đang tải đánh giá...</div> : reviews.length === 0 ? <section className="my-reviews-empty"><span><Star size={25}/></span><h2>Bạn chưa có đánh giá nào</h2><p>Sau khi trải nghiệm khóa học, bạn có thể chia sẻ nhận xét của mình tại trang khóa học.</p><Link to="/my-courses"><BookOpen size={16}/> Xem khóa học của tôi</Link></section> : <section className="my-reviews-list" aria-label="Danh sách đánh giá">
      {reviews.map((review) => <article className="my-review-card" key={review._id}>
        <div className="my-review-course">{review.courseId?.thumbnail ? <img src={review.courseId.thumbnail} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }}/> : <span><BookOpen size={20}/></span>}<div><small>KHÓA HỌC</small><b>{review.courseId?.title || "Khóa học không còn khả dụng"}</b></div><span className={`my-review-status ${review.status}`}>{review.status === "hidden" ? "Đang ẩn" : "Đã đăng"}</span></div>
        <div className="my-review-rating" aria-label={`${review.rating} trên 5 sao`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={17} fill={index < review.rating ? "currentColor" : "none"}/>)}</div>
        <p className="my-review-comment">{review.comment || "Bạn chưa viết nhận xét."}</p>
        <footer>{dateLabel(review.createdAt)}{review.courseId?._id && <Link to={`/courses/${review.courseId._id}`}>Xem khóa học</Link>}</footer>
      </article>)}
    </section>}
  </div></main>;
}
