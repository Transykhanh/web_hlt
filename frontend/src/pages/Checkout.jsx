import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import "./Checkout.css";

const formatPrice = (price) => new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
}).format(price);

export default function Checkout() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    async function loadOrder() {
      try {
        const response = await api.get(`/api/orders/${id}`);
        if (!active) return;
        const loadedOrder = response.data?.data;
        setOrder(loadedOrder);
        if (loadedOrder?.status === "paid") {
          navigate(`/learn/${loadedOrder.courseId?._id}`, { replace: true });
        }
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || "Không tải được đơn hàng.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadOrder();
    return () => { active = false; };
  }, [id, navigate]);

  useEffect(() => {
    if (order?.status !== "pending" || !order.expiresAt) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [order?.status, order?.expiresAt]);

  const handlePay = async () => {
    if (order?.expiresAt && new Date(order.expiresAt).getTime() <= Date.now()) {
      setNow(Date.now());
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/orders/${id}/pay`);
      navigate(`/learn/${order.courseId._id}`, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Thanh toán thất bại.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    setError("");
    try {
      await api.post(`/api/orders/${id}/cancel`);
      navigate(`/courses/${order.courseId._id}`, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Không thể hủy đơn hàng.");
      setBusy(false);
    }
  };

  if (loading) return <main className="checkout-page">Đang tải đơn hàng...</main>;
  if (error && !order) return <main className="checkout-page checkout-error" role="alert">{error}</main>;
  if (!order) return null;

  if (order.status !== "pending") {
    return (
      <main className="checkout-page">
        <section className="checkout-card">
          <p>Đơn hàng {order.status === "paid" ? "đã thanh toán" : order.status}</p>
          <Link to={`/courses/${order.courseId?._id}`}>Quay lại khóa học</Link>
        </section>
      </main>
    );
  }

  const remainingSeconds = Math.max(0, Math.ceil((new Date(order.expiresAt).getTime() - now) / 1000));
  const expired = remainingSeconds === 0;
  const countdown = remainingSeconds >= 3600
    ? `${Math.floor(remainingSeconds / 3600)}:${String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`
    : `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;
  return (
    <main className="checkout-page">
      <section className="checkout-card">
        <p className="checkout-code">Mã đơn: <strong>{order.orderCode}</strong></p>
        <div className="checkout-course">
          <h2>{order.courseId?.title}</h2>
          <p className="checkout-amount">{formatPrice(order.amount)}</p>
        </div>
        <div className="checkout-qr">
          <div className="checkout-mock-qr" role="img" aria-label="Mã thanh toán mô phỏng">
            <span>MOCK QR</span><code>{order.orderCode}</code>
          </div>
          <p className="checkout-hint">
            Thanh toán mô phỏng, không quét QR ngân hàng thật.<br />
            Đơn hết hạn lúc: {new Date(order.expiresAt).toLocaleString("vi-VN")}
          </p>
          {expired
            ? <p className="checkout-expired" role="status">Đơn đã hết hạn. Bạn không thể xác nhận thanh toán.</p>
            : <p className="checkout-countdown" role="timer" aria-live="off">Còn <strong>{countdown}</strong></p>}
        </div>
        {error && <p className="checkout-error" role="alert">{error}</p>}
        <div className="checkout-actions">
          <button className="btn-primary" onClick={handlePay} disabled={busy || expired}>
            {busy ? "Đang xử lý..." : expired ? "Đơn hàng đã hết hạn" : "Xác nhận thanh toán mô phỏng"}
          </button>
          <button className="btn-ghost" onClick={handleCancel} disabled={busy}>Hủy đơn</button>
        </div>
      </section>
    </main>
  );
}
