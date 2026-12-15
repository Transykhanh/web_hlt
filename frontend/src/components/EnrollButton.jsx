import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";

export default function EnrollButton({ course }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState("loading"); // loading | none | enrolled | paying
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const check = async () => {
      const token = localStorage.getItem("token");
      if (!token) {
        setStatus("none");
        return;
      }
      try {
        const { data } = await api.get("/api/enrollments/me", {
          params: { courseId: course._id },
        });
        if (data.data && data.data.status !== "cancelled") {
          setStatus("enrolled");
        } else {
          setStatus("none");
        }
      } catch {
        setStatus("none");
      }
    };
    check();
  }, [course._id]);

  const handleEnroll = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      navigate(`/login?redirect=${encodeURIComponent(`/courses/${course._id}`)}`);
      return;
    }
    setSubmitting(true);
    try {
      if (course.price === 0) {
        // Khóa miễn phí
        await api.post("/api/enrollments", { courseId: course._id });
        setStatus("enrolled");
      } else {
        // Khóa trả phí → tạo order rồi chuyển tới checkout
        const { data } = await api.post("/api/orders", { courseId: course._id });
        if (data.data.checkoutUrl) window.location.assign(data.data.checkoutUrl);
        else navigate(`/checkout/${data.data._id}`);
      }
    } catch (err) {
      alert(err.response?.data?.message || "Có lỗi xảy ra.");
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "loading") {
    return <button className="course-detail-btn course-detail-btn-primary" disabled>Đang kiểm tra...</button>;
  }

  if (status === "enrolled") {
    return (
      <button
        className="course-detail-btn course-detail-btn-primary"
        onClick={() => navigate(`/learn/${course._id}`)}
      >
        Vào học
      </button>
    );
  }

  return <button className="course-detail-btn course-detail-btn-primary" onClick={() => handleEnroll()} disabled={submitting}>
    {submitting ? "Đang xử lý..." : course.price === 0 ? "Đăng ký miễn phí" : "Thanh toán"}
  </button>;
}
