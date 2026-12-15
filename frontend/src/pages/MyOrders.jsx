import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import './MyOrders.css';

const TABS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'paid', label: 'Đã thanh toán' },
  { key: 'pending', label: 'Chờ thanh toán' },
  { key: 'cancelled', label: 'Đã hủy / hết hạn' },
];
const STATUS = {
  paid: ['Đã thanh toán', 'paid'],
  pending: ['Chờ thanh toán', 'pending'],
  expired: ['Đã hết hạn', 'expired'],
  cancelled: ['Đã hủy', 'cancelled'],
};
const money = (value) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value || 0);
const dateTime = (value) => value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';

export default function MyOrders() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('all');
  const [orders, setOrders] = useState([]);
  const [counts, setCounts] = useState({ all: 0, paid: 0, pending: 0, cancelled: 0 });
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/api/orders/me', { params: { status: tab, limit: 50 } });
      setOrders(data.data || []);
      setCounts(data.counts || { all: 0, paid: 0, pending: 0, cancelled: 0 });
    } catch (err) {
      if (err.response?.status === 401) {
        navigate(`/login?redirect=${encodeURIComponent('/my-orders')}`, { replace: true });
        return;
      }
      setError(err.response?.data?.message || 'Không tải được danh sách đơn hàng.');
    } finally {
      setLoading(false);
    }
  }, [navigate, tab]);

  useEffect(() => { load(); }, [load]);

  const visibleOrders = useMemo(() => orders, [orders]);

  const cancelOrder = async (order) => {
    if (!window.confirm(`Bạn có chắc muốn hủy đơn ${order.orderCode}?`)) return;
    setBusyId(order._id);
    try {
      await api.post(`/api/orders/${order._id}/cancel`);
      if (detail?._id === order._id) setDetail(null);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể hủy đơn hàng.');
    } finally {
      setBusyId('');
    }
  };

  const buyAgain = async (order) => {
    const courseId = order.courseId?._id;
    if (!courseId) return setError('Khóa học của đơn hàng này hiện không còn khả dụng.');
    setBusyId(order._id);
    setError('');
    try {
      const { data } = await api.post('/api/orders', { courseId, paymentMethod: 'stripe' });
      if (data.data.checkoutUrl) window.location.assign(data.data.checkoutUrl);
      else navigate(`/checkout/${data.data._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Không tạo được đơn hàng mới.');
    } finally {
      setBusyId('');
    }
  };

  const actions = (order) => <div className="order-actions">
    {order.status === 'paid' && <>
      <button className="order-btn primary" onClick={() => navigate(`/learn/${order.courseId?._id}`)} disabled={!order.courseId}>Vào học</button>
      <button className="order-btn" onClick={() => setDetail(order)}>Chi tiết</button>
    </>}
    {order.status === 'pending' && <>
      <button className="order-btn primary" onClick={() => navigate(`/checkout/${order._id}`)}>Tiếp tục thanh toán</button>
      <button className="order-btn danger" onClick={() => cancelOrder(order)} disabled={busyId === order._id}>{busyId === order._id ? 'Đang hủy…' : 'Hủy đơn'}</button>
    </>}
    {(order.status === 'expired' || order.status === 'cancelled') && <>
      <button className="order-btn" onClick={() => buyAgain(order)} disabled={busyId === order._id}>{busyId === order._id ? 'Đang tạo…' : 'Mua lại'}</button>
      <button className="order-btn" onClick={() => setDetail(order)}>Chi tiết</button>
    </>}
  </div>;

  return <main className="my-orders-page"><div className="my-orders-shell">
    <nav className="order-tabs" aria-label="Lọc đơn hàng">
      {TABS.map((item) => <button key={item.key} type="button" className={`order-tab${tab === item.key ? ' active' : ''}`} aria-current={tab === item.key ? 'page' : undefined} onClick={() => setTab(item.key)}>
        {item.label}<span className="count">{counts[item.key] ?? 0}</span>
      </button>)}
    </nav>

    {error && <div className="order-error" role="alert"><span>{error}</span><button onClick={load}>Thử lại</button></div>}
    {loading ? <div className="order-empty">Đang tải đơn hàng…</div> : visibleOrders.length === 0 ? <section className="order-empty">
      <p>{tab === 'all' ? 'Bạn chưa có đơn hàng nào.' : 'Không có đơn hàng trong trạng thái này.'}</p>
      {tab === 'all' && <><p>Khám phá các khóa học để bắt đầu học tập.</p><Link className="order-btn primary" to="/courses">Khám phá khóa học</Link></>}
    </section> : <section className="order-list" aria-label="Danh sách đơn hàng">
      {visibleOrders.map((order) => {
        const [label, statusClass] = STATUS[order.status] || [order.status, ''];
        return <article className="order-row" key={order._id}>
          <div className="order-row-head"><span className="order-code">{order.orderCode}</span><span className={`order-status ${statusClass}`}>{label}</span></div>
          <div className="order-course">{order.courseId?.title || 'Khóa học không còn khả dụng'}</div>
          <div className="order-meta"><span>{money(order.amount)}</span><i>·</i><span>{dateTime(order.createdAt)}</span>{order.status === 'pending' ? <><i>·</i><span>Hết hạn {dateTime(order.expiresAt)}</span></> : order.paymentMethod && <><i>·</i><span>{order.paymentMethod}</span></>}</div>
          {actions(order)}
        </article>;
      })}
    </section>}

    {detail && <div className="order-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setDetail(null)}>
      <section className="order-modal" role="dialog" aria-modal="true" aria-labelledby="order-modal-title">
        <header><h2 id="order-modal-title">Chi tiết đơn hàng</h2><button type="button" aria-label="Đóng" onClick={() => setDetail(null)}>×</button></header>
        <dl>
          <div><dt>Mã đơn</dt><dd>{detail.orderCode}</dd></div>
          <div><dt>Khóa học</dt><dd>{detail.courseId?.title || 'Không còn khả dụng'}</dd></div>
          <div><dt>Số tiền</dt><dd>{money(detail.amount)}</dd></div>
          <div><dt>Phương thức</dt><dd>{detail.paymentMethod || '—'}</dd></div>
          <div><dt>Trạng thái</dt><dd className={`order-status ${STATUS[detail.status]?.[1]}`}>{STATUS[detail.status]?.[0] || detail.status}</dd></div>
          <div><dt>Tạo lúc</dt><dd>{dateTime(detail.createdAt)}</dd></div>
          {detail.status === 'pending' && <div><dt>Hết hạn lúc</dt><dd>{dateTime(detail.expiresAt)}</dd></div>}
          {detail.payment?.paidAt && <div><dt>Thanh toán lúc</dt><dd>{dateTime(detail.payment.paidAt)}</dd></div>}
          {detail.payment?.transactionCode && <div><dt>Mã giao dịch</dt><dd>{detail.payment.transactionCode}</dd></div>}
        </dl>
        {detail.status === 'pending' && <div className="order-modal-actions"><button className="order-btn primary" onClick={() => navigate(`/checkout/${detail._id}`)}>Tiếp tục thanh toán</button><button className="order-btn danger" onClick={() => cancelOrder(detail)} disabled={busyId === detail._id}>Hủy đơn</button></div>}
      </section>
    </div>}
  </div></main>;
}
