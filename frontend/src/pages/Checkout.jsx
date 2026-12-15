import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import api from "../services/api";
import "./Checkout.css";

const statusLabel = {
  paid: "Đơn hàng đã thanh toán.",
  expired: "Đơn hàng đã hết hạn.",
  cancelled: "Đơn hàng đã bị hủy.",
};

export default function Checkout() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const loadOrder = async () => {
      try {
        const { data } = await api.get(`/api/orders/${id}`);
        if (!active) return;
        const loadedOrder = data?.data;
        setOrder(loadedOrder);
        if (loadedOrder?.status === "paid") {
          navigate(`/learn/${loadedOrder.courseId?._id}`, { replace: true });
        } else if (loadedOrder?.status === "pending") {
          if (loadedOrder.checkoutUrl) window.location.assign(loadedOrder.checkoutUrl);
          else if (loadedOrder.stripeSessionId) {
            navigate(`/checkout/success?session_id=${encodeURIComponent(loadedOrder.stripeSessionId)}`, { replace: true });
          }
        }
      } catch (requestError) {
        if (active) setError(requestError.response?.data?.message || "Không thể tải đơn hàng.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadOrder();
    return () => { active = false; };
  }, [id, navigate]);

  if (loading) return <main className="checkout-page">Đang tải đơn hàng...</main>;
  if (error) return <main className="checkout-page checkout-error" role="alert">{error}</main>;
  if (!order) return null;
  if (order.status === "pending") return <main className="checkout-page"><section className="checkout-card checkout-redirecting"><LoaderCircle size={24}/><p>Đang chuyển đến trang thanh toán Stripe...</p></section></main>;

  return <main className="checkout-page"><section className="checkout-card">
    <h1>{statusLabel[order.status] || `Trạng thái đơn hàng: ${order.status}`}</h1>
    <p>{order.courseId?.title}</p>
    <Link to={order.status === "paid" ? `/learn/${order.courseId?._id}` : "/my-orders"}>
      {order.status === "paid" ? "Vào học" : "Quay lại đơn hàng"}
    </Link>
  </section></main>;
}
