import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, CreditCard, Play, QrCode, Receipt, RotateCcw, Search, Wallet, X } from 'lucide-react';
import api from '../services/api';
import './MyOrders.css';

const ORDERS_ENDPOINT = '/api/orders/me';
const PAGE_SIZE = 8;

const money = (value) => Number(value) > 0 ? new Intl.NumberFormat('vi-VN').format(value) + ' ₫' : 'Miễn phí';
const pad = (n) => String(n).padStart(2, '0');
const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const STATUS = {
  paid: { label: 'Đã thanh toán', icon: Check },
  pending: { label: 'Chờ thanh toán', icon: Clock3 },
  cancelled: { label: 'Đã hủy', icon: X },
};

const METHODS = {
  mock_qr: { label: 'QR Code', icon: QrCode },
  qr: { label: 'QR Code', icon: QrCode },
  vnpay: { label: 'VNPay', icon: QrCode },
  momo: { label: 'MoMo', icon: Wallet },
  bank_transfer: { label: 'Chuyển khoản', icon: CreditCard },
  card: { label: 'Thẻ', icon: CreditCard },
  free: { label: 'Miễn phí', icon: Wallet },
};

const normalizeStatus = (status) => {
  const value = String(status || '').toLowerCase();
  if (['paid', 'success', 'completed', 'succeeded'].includes(value)) return 'paid';
  if (['cancelled', 'canceled', 'failed', 'expired', 'refunded'].includes(value)) return 'cancelled';
  return 'pending';
};

const normalizeOrder = (order) => {
  const course = order.courseId || order.course || order.items?.[0]?.courseId || order.items?.[0] || {};
  return {
    id: order._id,
    code: order.orderCode || order.code || `ORD-${String(order._id).slice(-6).toUpperCase()}`,
    status: normalizeStatus(order.status),
    method: order.paymentMethod || order.method || 'mock_qr',
    amount: order.totalAmount ?? order.amount ?? course.price ?? 0,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    course: { id: course._id, title: course.title || 'Khóa học', thumbnail: course.thumbnail },
  };
};

const TABS = [
  ['all', 'Tất cả'],
  ['paid', 'Đã thanh toán'],
  ['pending', 'Chờ thanh toán'],
  ['cancelled', 'Đã hủy'],
];

const PERIODS = [
  ['all', 'Mọi thời gian'],
  ['7', '7 ngày qua'],
  ['30', '30 ngày qua'],
  ['90', '3 tháng qua'],
];

const EMPTY_COPY = {
  all: 'Bạn chưa có đơn hàng nào. Hãy chọn một khóa học để bắt đầu.',
  paid: 'Chưa có đơn hàng đã thanh toán.',
  pending: 'Không có đơn hàng nào đang chờ thanh toán.',
  cancelled: 'Không có đơn hàng nào đã hủy.',
};

function StatusBadge({ status }) {
  const { label, icon: Icon } = STATUS[status];
  return <span className={`order-status ${status}`}><Icon size={13} strokeWidth={2.6} aria-hidden="true"/>{label}</span>;
}

function MethodBadge({ method }) {
  const { label, icon: Icon } = METHODS[method] || { label: method, icon: CreditCard };
  return <span className="order-method"><Icon size={14} aria-hidden="true"/>{label}</span>;
}

function OrderCard({ order }) {
  const [open, setOpen] = useState(false);
  const { course, status } = order;
  const learnUrl = `/learn/${course.id}`;
  const courseUrl = `/courses/${course.id}`;
  const detailId = `order-detail-${order.id}`;

  return <li className="order-card">
    <div className="order-row">
      <div className="order-main">
        <span className="order-thumb">
          {course.thumbnail ? <img src={course.thumbnail} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }}/> : <BookOpen size={20} aria-hidden="true"/>}
        </span>
        <div className="order-info">
          <Link className="order-title" to={courseUrl} title={course.title}>{course.title}</Link>
          <div className="order-meta">
            <span className="order-code">{order.code}</span>
            <span className="order-date"><CalendarDays size={13} aria-hidden="true"/>{formatDateTime(order.createdAt)}</span>
          </div>
        </div>
      </div>

      <MethodBadge method={order.method}/>

      <div className="order-amount">
        <b className={status === 'cancelled' ? 'is-muted' : ''}>{money(order.amount)}</b>
        <small>Tổng thanh toán</small>
      </div>

      <div className="order-side">
        <StatusBadge status={status}/>
        <div className="order-actions">
          {status === 'paid' && <Link className="order-btn primary" to={learnUrl}><Play size={14} fill="currentColor" aria-hidden="true"/>Vào học</Link>}
          {status === 'cancelled' && <Link className="order-btn rebuy" to={courseUrl}><RotateCcw size={14} aria-hidden="true"/>Mua lại</Link>}
          {status === 'pending' && <Link className="order-btn pay" to={courseUrl}><QrCode size={14} aria-hidden="true"/>Thanh toán</Link>}
          <button type="button" className="order-link" aria-expanded={open} aria-controls={detailId} onClick={() => setOpen((v) => !v)}>
            Chi tiết<ChevronRight size={15} aria-hidden="true"/>
          </button>
        </div>
      </div>
    </div>

    {open && <dl className="order-detail" id={detailId}>
      <div><dt>Mã đơn</dt><dd>{order.code}</dd></div>
      <div><dt>Ngày tạo</dt><dd>{formatDateTime(order.createdAt)}</dd></div>
      <div><dt>Thanh toán lúc</dt><dd>{status === 'paid' ? formatDateTime(order.paidAt || order.createdAt) : '—'}</dd></div>
      <div><dt>Phương thức</dt><dd>{(METHODS[order.method] || { label: order.method }).label}</dd></div>
    </dl>}
  </li>;
}

function Pagination({ page, totalPages, total, onChange }) {
  if (totalPages <= 1) return null;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  return <nav className="orders-pagination" aria-label="Phân trang đơn hàng">
    <span>Hiển thị {from}–{to} trên {total} đơn</span>
    <div className="orders-pages">
      <button type="button" disabled={page === 1} onClick={() => onChange(page - 1)} aria-label="Trang trước"><ChevronLeft size={16}/></button>
      {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) =>
        <button key={n} type="button" aria-current={n === page ? 'page' : undefined} onClick={() => onChange(n)}>{n}</button>)}
      <button type="button" disabled={page === totalPages} onClick={() => onChange(page + 1)} aria-label="Trang sau"><ChevronRight size={16}/></button>
    </div>
  </nav>;
}

export default function MyOrders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('all');
  const [period, setPeriod] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const { data } = await api.get(ORDERS_ENDPOINT);
      setOrders((data.data || data.orders || []).map(normalizeOrder));
    } catch (requestError) {
      if (requestError.response?.status === 401) navigate(`/login?redirect=${encodeURIComponent('/orders')}`, { replace: true });
      else setError(requestError.response?.data?.message || 'Không thể tải lịch sử đơn hàng.');
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!localStorage.getItem('token')) { navigate(`/login?redirect=${encodeURIComponent('/orders')}`, { replace: true }); return; }
    load();
  }, [navigate]);

  useEffect(() => { setPage(1); }, [filter, period, keyword]);

  const inPeriod = useMemo(() => {
    if (period === 'all') return orders;
    const since = Date.now() - Number(period) * 86400000;
    return orders.filter((o) => new Date(o.createdAt).getTime() >= since);
  }, [orders, period]);

  const counts = useMemo(() => ({
    all: inPeriod.length,
    paid: inPeriod.filter((o) => o.status === 'paid').length,
    pending: inPeriod.filter((o) => o.status === 'pending').length,
    cancelled: inPeriod.filter((o) => o.status === 'cancelled').length,
  }), [inPeriod]);

  const visible = useMemo(() => {
    const q = keyword.trim().toLocaleLowerCase('vi');
    return inPeriod
      .filter((o) => filter === 'all' || o.status === filter)
      .filter((o) => !q || o.code.toLocaleLowerCase('vi').includes(q) || o.course.title.toLocaleLowerCase('vi').includes(q))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [inPeriod, filter, keyword]);

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const pageItems = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const isFiltered = keyword.trim() || period !== 'all';

  if (!localStorage.getItem('token')) return null;
  return <main className="orders-page"><div className="orders-shell">
    <header className="orders-hero">
      <div>
        <span className="orders-eyebrow"><Receipt size={14} aria-hidden="true"/>Lịch sử mua hàng</span>
        <h1>Đơn hàng của tôi</h1>
        <p>Theo dõi thanh toán và truy cập nhanh các khóa học bạn đã mua.</p>
      </div>
      <Link to="/courses" className="orders-explore">Khám phá khóa học <ArrowRight size={16} aria-hidden="true"/></Link>
    </header>

    <section className="orders-toolbar" aria-label="Bộ lọc đơn hàng">
      <div className="orders-tabs" role="tablist" aria-label="Trạng thái đơn hàng">
        {TABS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key} className={`orders-tab ${filter === key ? 'is-active' : ''}`} onClick={() => setFilter(key)}>
          {label}<span className={`orders-tab-count ${counts[key] === 0 ? 'is-zero' : ''}`}>{counts[key]}</span>
        </button>)}
      </div>
      <div className="orders-filters">
        <label className="orders-search">
          <Search size={16} aria-hidden="true"/>
          <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Mã đơn hoặc tên khóa học" aria-label="Tìm theo mã đơn hoặc tên khóa học"/>
          {keyword && <button type="button" onClick={() => setKeyword('')} aria-label="Xóa tìm kiếm"><X size={14}/></button>}
        </label>
        <label className="orders-period">
          <CalendarDays size={15} aria-hidden="true"/>
          <select aria-label="Khoảng thời gian" value={period} onChange={(event) => setPeriod(event.target.value)}>
            {PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
    </section>

    {error && <div className="orders-error" role="alert"><span>{error}</span><button type="button" onClick={load}>Thử lại</button></div>}

    {loading ? <div className="orders-list" aria-label="Đang tải đơn hàng">{[1, 2, 3].map((n) => <div className="orders-skeleton" key={n}/>)}</div>
      : !error && (pageItems.length ? <>
        <ul className="orders-list">{pageItems.map((order) => <OrderCard key={order.id} order={order}/>)}</ul>
        <Pagination page={page} totalPages={totalPages} total={visible.length} onChange={setPage}/>
      </> : <section className="orders-empty">
        <span className="orders-empty-icon">{isFiltered ? <Search size={28}/> : <Receipt size={28}/>}</span>
        <h2>{isFiltered ? 'Không tìm thấy đơn hàng phù hợp' : 'Chưa có đơn hàng nào trong mục này'}</h2>
        <p>{isFiltered ? 'Thử đổi từ khóa tìm kiếm hoặc khoảng thời gian.' : EMPTY_COPY[filter]}</p>
        <Link to="/courses">Khám phá khóa học <ArrowRight size={15} aria-hidden="true"/></Link>
      </section>)}
  </div></main>;
}