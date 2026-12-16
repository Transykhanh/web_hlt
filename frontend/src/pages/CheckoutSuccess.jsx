import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, CircleAlert, LoaderCircle } from "lucide-react";
import api from "../services/api";
import "./CheckoutSuccess.css";

const formatMoney = (amount) => new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
}).format(amount || 0);

export default function CheckoutSuccess() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const [state, setState] = useState(sessionId ? "confirming" : "error");
  const [order, setOrder] = useState(null);

  useEffect(() => {
    if (!sessionId) return undefined;

    let active = true;
    let attempts = 0;
    let timer;

    const checkPayment = async () => {
      try {
        const { data } = await api.get(`/api/orders/by-session/${encodeURIComponent(sessionId)}`);
        if (!active) return;
        const currentOrder = data.data;

        if (currentOrder.status === "paid") {
          setOrder(currentOrder);
          setState("paid");
          const receiptStatus = currentOrder.payment?.receiptEmailStatus;
          if (["sent", "failed"].includes(receiptStatus)) return;
          attempts += 1;
          if (attempts >= 30) return;
          timer = window.setTimeout(checkPayment, 2000);
          return;
        }

        if (["expired", "cancelled"].includes(currentOrder.status)) {
          setState("not-paid");
          return;
        }
      } catch (error) {
        if (!active) return;
        if ([401, 404].includes(error.response?.status)) {
          setState("error");
          return;
        }
      }

      attempts += 1;
      if (attempts >= 30) {
        setState("delayed");
        return;
      }
      timer = window.setTimeout(checkPayment, 2000);
    };

    void checkPayment();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [sessionId]);

  if (state === "paid" && order) {
    const receiptStatus = order.payment?.receiptEmailStatus;
    const receiptMessage = receiptStatus === "sent"
      ? "Hóa đơn đã được gửi đến hộp thư nhận thanh toán. Với cấu hình kiểm thử, hãy kiểm tra inbox Mailtrap."
      : receiptStatus === "failed"
        ? "Thanh toán đã thành công nhưng gửi hóa đơn đang gặp lỗi. Stripe sẽ thử gửi lại; bạn vẫn có thể xem đơn hàng của mình."
        : "Thanh toán đã thành công. Hóa đơn đang được gửi đến hộp thư nhận thanh toán.";

    return <main className="checkout-page"><section className="checkout-card checkout-success-card" aria-live="polite">
      <CheckCircle2 className="checkout-success-icon is-paid" size={48}/>
      <h1>Thanh toán thành công</h1>
      <p>{receiptMessage}</p>
      <div className="cs-order">
        <div className="cs-order-row"><span>Mã đơn hàng</span><b>{order.orderCode}</b></div>
        <div className="cs-order-row"><span>Khóa học</span><b>{order.courseId?.title || "Khóa học"}</b></div>
        <div className="cs-order-row"><span>Số tiền</span><b className="cs-amount">{formatMoney(order.amount)}</b></div>
        {order.paidAt && <div className="cs-order-row"><span>Thời gian</span><b>{new Date(order.paidAt).toLocaleString("vi-VN")}</b></div>}
      </div>
      <div className="cs-actions">
        <Link className="cs-btn cs-btn-primary" to={`/learn/${order.courseId?._id}`}>Bắt đầu học ngay</Link>
        <Link className="cs-btn" to="/my-orders">Xem đơn hàng</Link>
      </div>
    </section></main>;
  }

  if (state === "confirming") return <main className="checkout-page"><section className="checkout-card checkout-success-card" aria-live="polite">
    <LoaderCircle className="checkout-success-icon is-spinning" size={38}/>
    <h1>Đang xác nhận thanh toán</h1>
    <p>Stripe đang gửi kết quả thanh toán. Trang sẽ cập nhật khi xác nhận xong.</p>
    <small><CheckCircle2 size={14}/> Vui lòng giữ trang này mở trong giây lát.</small>
  </section></main>;

  if (state === "not-paid") return <main className="checkout-page"><section className="checkout-card checkout-success-card">
    <CircleAlert className="checkout-success-icon is-warning" size={40}/>
    <h1>Thanh toán chưa hoàn tất</h1>
    <p>Đơn hàng đã hết hạn hoặc bị hủy. Hãy tạo đơn mới để tiếp tục.</p>
    <Link className="cs-btn cs-btn-primary" to="/my-orders">Quay lại đơn hàng</Link>
  </section></main>;

  if (state === "delayed") return <main className="checkout-page"><section className="checkout-card checkout-success-card">
    <LoaderCircle className="checkout-success-icon is-spinning" size={38}/>
    <h1>Thanh toán đang được xử lý</h1>
    <p>Chưa nhận được xác nhận từ Stripe. Kiểm tra trạng thái đơn hàng sau ít phút.</p>
    <Link className="cs-btn cs-btn-primary" to="/my-orders">Xem đơn hàng</Link>
  </section></main>;

  return <main className="checkout-page"><section className="checkout-card checkout-success-card">
    <CircleAlert className="checkout-success-icon is-warning" size={40}/>
    <h1>Không thể xác minh thanh toán</h1>
    <p>Đăng nhập bằng tài khoản đã tạo đơn hàng rồi kiểm tra lại đơn hàng.</p>
    <Link className="cs-btn cs-btn-primary" to="/my-orders">Xem đơn hàng</Link>
  </section></main>;
}
