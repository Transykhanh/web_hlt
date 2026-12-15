import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert, LoaderCircle } from 'lucide-react';
import api from '../services/api';
import './CheckoutSuccess.css';

export default function CheckoutSuccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const sessionId = searchParams.get('session_id');
  const [state, setState] = useState('confirming');

  useEffect(() => {
    if (!sessionId) {
      setState('error');
      return undefined;
    }

    let active = true;
    let attempts = 0;
    let timer;
    const checkPayment = async () => {
      try {
        const { data } = await api.get(`/api/orders/by-session/${encodeURIComponent(sessionId)}`);
        if (!active) return;
        const order = data.data;
        if (order.status === 'paid') {
          navigate(`/learn/${order.courseId?._id}`, { replace: true });
          return;
        }
        if (['expired', 'cancelled'].includes(order.status)) {
          setState('not-paid');
          return;
        }
      } catch (error) {
        if (!active) return;
        if (error.response?.status === 404 || error.response?.status === 401) {
          setState('error');
          return;
        }
      }

      attempts += 1;
      if (attempts >= 30) {
        setState('delayed');
        return;
      }
      timer = window.setTimeout(checkPayment, 2000);
    };

    void checkPayment();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [sessionId, navigate]);

  return <main className="checkout-page"><section className="checkout-card checkout-success-card" aria-live="polite">
    {state === 'confirming' && <><LoaderCircle className="checkout-success-icon is-spinning" size={38}/><h1>Đang xác nhận thanh toán</h1><p>Stripe đang gửi kết quả thanh toán. Trang sẽ tự chuyển đến khóa học sau khi xác nhận.</p></>}
    {state === 'delayed' && <><LoaderCircle className="checkout-success-icon is-spinning" size={38}/><h1>Thanh toán đang được xử lý</h1><p>Chưa nhận được xác nhận từ Stripe. Bạn có thể kiểm tra trạng thái trong đơn hàng của mình.</p><Link to="/my-orders">Xem đơn hàng</Link></>}
    {state === 'not-paid' && <><CircleAlert className="checkout-success-icon is-warning" size={38}/><h1>Thanh toán chưa hoàn tất</h1><p>Đơn hàng đã hết hạn hoặc bị hủy. Hãy tạo đơn mới để tiếp tục.</p><Link to="/my-orders">Quay lại đơn hàng</Link></>}
    {state === 'error' && <><CircleAlert className="checkout-success-icon is-warning" size={38}/><h1>Không thể xác minh thanh toán</h1><p>Hãy đăng nhập đúng tài khoản đã tạo đơn, sau đó kiểm tra lại đơn hàng.</p><Link to="/my-orders">Xem đơn hàng</Link></>}
    {state === 'confirming' && <small><CheckCircle2 size={14}/> Không đóng trang trong lúc xác nhận</small>}
  </section></main>;
}
