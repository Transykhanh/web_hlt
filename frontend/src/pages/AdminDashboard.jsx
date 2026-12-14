import { useEffect, useState } from 'react';
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Check, Clock3, GraduationCap, LoaderCircle, Star, Users, Wallet, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import './AdminDashboard.css';

const money = (value) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value || 0);
const signed = (value) => `${value > 0 ? '+' : ''}${value}`;
const fmtDate = (value, options = { day: '2-digit', month: '2-digit', year: 'numeric' }) => value ? new Date(value).toLocaleDateString('vi-VN', options) : '—';
const timeAgo = (value) => {
  if (!value) return 'Chưa rõ thời gian';
  const hours = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 3600000));
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days} ngày trước` : fmtDate(value);
};
const statusText = { paid: 'Đã thanh toán', pending: 'Đang chờ', expired: 'Hết hạn', cancelled: 'Đã hủy' };
const categoryColors = ['#1d3557', '#e76f51', '#2e8b57', '#e8a33d', '#7284a0', '#8c5bb3'];

function RevenueChart({ rows }) {
  const width = 700, height = 250, left = 58, right = 14, top = 18, bottom = 42;
  const max = Math.max(1, ...rows.map((row) => row.revenue));
  const points = rows.map((row, i) => ({ x: left + (i / Math.max(1, rows.length - 1)) * (width - left - right), y: top + (1 - row.revenue / max) * (height - top - bottom), ...row }));
  const line = points.map((point) => `${point.x},${point.y}`).join(' ');
  const area = points.length ? `M ${points[0].x} ${height - bottom} L ${points.map((point) => `${point.x} ${point.y}`).join(' L ')} L ${points.at(-1).x} ${height - bottom} Z` : '';
  const labels = [0, .25, .5, .75, 1].map((fraction) => ({ y: top + fraction * (height - top - bottom), value: max * (1 - fraction) }));
  return <svg className="adm-revenue-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Biểu đồ doanh thu 30 ngày gần nhất">
    <defs><linearGradient id="adm-revenue-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#e76f51" stopOpacity=".24"/><stop offset="100%" stopColor="#e76f51" stopOpacity="0"/></linearGradient></defs>
    {labels.map((label) => <g key={label.y}><line x1={left} x2={width - right} y1={label.y} y2={label.y} stroke="#edf0f4"/><text x={left - 9} y={label.y + 4} textAnchor="end" className="adm-chart-label">{label.value >= 1000000 ? `${(label.value / 1000000).toFixed(1)}M` : `${Math.round(label.value / 1000)}K`}</text></g>)}
    <path d={area} fill="url(#adm-revenue-fill)"/><polyline points={line} fill="none" stroke="#e76f51" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
    {points.filter((_point, index) => index % 5 === 0 || index === points.length - 1).map((point) => <g key={point.date}><circle cx={point.x} cy={point.y} r="4" fill="#fff" stroke="#e76f51" strokeWidth="2"><title>{fmtDate(point.date)} · {money(point.revenue)} · {point.orders} đơn</title></circle><text x={point.x} y={height - 12} textAnchor="middle" className="adm-chart-label">{new Date(`${point.date}T00:00:00`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}</text></g>)}
  </svg>;
}

function polar(cx, cy, radius, angle) { const rad = (angle - 90) * Math.PI / 180; return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) }; }
function PieChart({ rows }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  let angle = 0;
  const slices = rows.map((row, index) => {
    const start = angle, sweep = total ? (row.count / total) * 360 : 0; angle += sweep;
    if (sweep >= 359.99) return { ...row, color: categoryColors[index % categoryColors.length], path: null, full: true };
    const from = polar(90, 90, 76, start), to = polar(90, 90, 76, start + sweep);
    return { ...row, color: categoryColors[index % categoryColors.length], path: `M 90 90 L ${from.x} ${from.y} A 76 76 0 ${sweep > 180 ? 1 : 0} 1 ${to.x} ${to.y} Z` };
  });
  return <div className="adm-category-chart"><svg viewBox="0 0 180 180" role="img" aria-label="Số khóa học theo danh mục">{!total ? <circle cx="90" cy="90" r="76" fill="#edf0f4"/> : slices.map((slice) => slice.full ? <circle key={slice.categoryId} cx="90" cy="90" r="76" fill={slice.color}><title>{slice.category}: {slice.count} khóa</title></circle> : <path key={slice.categoryId} d={slice.path} fill={slice.color}><title>{slice.category}: {slice.count} khóa</title></path>)}<circle cx="90" cy="90" r="45" fill="#fff"/><text x="90" y="86" textAnchor="middle" className="adm-donut-count">{total}</text><text x="90" y="105" textAnchor="middle" className="adm-donut-label">khóa học</text></svg><div className="adm-category-legend">{rows.map((row, index) => <div key={row.categoryId}><i style={{ background: categoryColors[index % categoryColors.length] }}/><span>{row.category}</span><b>{row.count}</b></div>)}{!rows.length && <span className="adm-muted">Chưa có dữ liệu danh mục</span>}</div></div>;
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = async () => {
    const response = await api.get('/api/admin/dashboard');
    setData(response.data.data);
  };
  useEffect(() => { let active = true; api.get('/api/admin/dashboard').then((response) => { if (active) setData(response.data.data); }).catch((err) => { if (active) setError(err.response?.data?.message || 'Không thể tải dashboard.'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);

  const review = async (course, action) => {
    let reviewNote = '';
    if (action === 'reject') { reviewNote = window.prompt(`Lý do từ chối khóa “${course.title}”:`)?.trim() || ''; if (!reviewNote) return; }
    setBusyId(course._id); setError('');
    try { await api.post(`/api/admin/courses/${course._id}/${action}`, { reviewNote }); setNotice(action === 'approve' ? 'Đã duyệt khóa học.' : 'Đã từ chối khóa học.'); await load(); }
    catch (err) { setError(err.response?.data?.message || 'Không thể cập nhật khóa học.'); }
    finally { setBusyId(''); }
  };

  if (loading) return <div className="adm-page"><div className="adm-loading"><LoaderCircle className="adm-spin"/>Đang tải tổng quan...</div></div>;
  if (!data) return <div className="adm-page"><div className="adm-alert">{error || 'Không có dữ liệu dashboard.'}</div></div>;
  const { stats, revenue, coursesByCategory, pendingCourses, recentOrders, recentReviews, topInstructors } = data;
  const name = (() => { try { return JSON.parse(atob(localStorage.getItem('token')?.split('.')[1] || '')).fullName || 'Quản trị viên'; } catch { return 'Quản trị viên'; } })();
  const kpis = [
    { id: 'courses', label: 'Tổng khóa học', value: stats.totalCourses, detail: `${stats.publishedCourses} đã xuất bản`, delta: stats.courseWeeklyDelta, icon: BookOpen, color: 'blue' },
    { id: 'users', label: 'Người dùng', value: stats.totalUsers, detail: `${stats.totalStudents} học viên · ${stats.totalInstructors} giảng viên`, delta: stats.userWeeklyDelta, icon: Users, color: 'purple' },
    { id: 'payments', label: 'Đơn đã thanh toán', value: stats.paidOrderCount, detail: money(stats.totalRevenue), icon: Wallet, color: 'green' },
    { label: 'Khóa chờ duyệt', value: stats.pendingCourses, detail: `${stats.pendingOrders24h} đơn mới trong 24 giờ`, icon: Clock3, color: 'orange', to: '/admin/courses/pending' },
  ];

  return <div className="adm-page">
    <div className="adm-welcome"><div><span className="adm-eyebrow">BẢNG ĐIỀU KHIỂN</span><h1>Xin chào, {name}!</h1><p>Đây là tình hình hệ thống của bạn hôm nay.</p></div><div className="adm-today"><Clock3 size={16}/>{new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div></div>
    {notice && <div className="adm-notice"><Check size={16}/>{notice}<button onClick={() => setNotice('')} aria-label="Đóng"><X size={15}/></button></div>}{error && <div className="adm-alert">{error}</div>}
    <section className="adm-kpis">{kpis.map(({ id, label, value, detail, delta, icon: Icon, color, to }) => <article id={id} className="adm-kpi" key={label}><div className={`adm-kpi-icon ${color}`}><Icon size={23}/></div><div className="adm-kpi-copy"><span>{label}</span><strong>{Number(value || 0).toLocaleString('vi-VN')}</strong><small>{detail}</small></div>{to ? <Link to={to} className="adm-kpi-arrow" aria-label="Mở khóa học chờ duyệt"><ArrowRight size={17}/></Link> : delta !== undefined && <span className={`adm-kpi-delta ${delta >= 0 ? 'positive' : 'negative'}`}>{delta >= 0 ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {signed(delta)} tuần</span>}</article>)}</section>
    <section className="adm-chart-grid"><article className="adm-panel adm-revenue-panel" id="payments"><div className="adm-panel-heading"><div><span className="adm-panel-icon"><Activity size={17}/></span><div><h2>Doanh thu 30 ngày</h2><p>Doanh thu theo đơn đã thanh toán</p></div></div><div className="adm-revenue-total"><strong>{money(revenue.total)}</strong><span className={revenue.growthPercent >= 0 ? 'positive' : 'negative'}>{revenue.growthPercent >= 0 ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {Math.abs(revenue.growthPercent)}% so với 30 ngày trước</span></div></div><RevenueChart rows={revenue.daily}/></article>
      <article className="adm-panel adm-category-panel"><div className="adm-panel-heading"><div><span className="adm-panel-icon warm"><BookOpen size={17}/></span><div><h2>Khóa theo danh mục</h2><p>Phân bố khóa học hiện có</p></div></div></div><PieChart rows={coursesByCategory}/></article></section>
    <section className="adm-panel adm-pending-panel"><div className="adm-panel-heading"><div><span className="adm-panel-icon orange"><Clock3 size={17}/></span><div><h2>Khóa học chờ duyệt <em>{stats.pendingCourses}</em></h2><p>Ưu tiên xem xét nội dung mới gửi</p></div></div><Link to="/admin/courses/pending">Xem tất cả <ArrowRight size={15}/></Link></div>{pendingCourses.length ? <div className="adm-pending-list">{pendingCourses.map((course) => <article className="adm-pending-row" key={course._id}><div className="adm-course-thumb">{course.thumbnail ? <img src={course.thumbnail} alt=""/> : <BookOpen size={19}/>}</div><div className="adm-pending-info"><strong>{course.title}</strong><span>{course.instructorId?.fullName || 'Giảng viên'} · {course.categoryId?.name || 'Chưa phân loại'} · Gửi {timeAgo(course.submittedAt)}</span></div><b className="adm-course-price">{course.price ? money(course.price) : 'Miễn phí'}</b><div className="adm-pending-actions"><button disabled={busyId === course._id} onClick={() => review(course, 'approve')}><Check size={14}/> Duyệt</button><button className="reject" disabled={busyId === course._id} onClick={() => review(course, 'reject')}>Từ chối</button></div></article>)}</div> : <div className="adm-empty"><span><Check size={19}/></span><b>Không có khóa học chờ duyệt</b><small>Hàng đợi đang được xử lý xong.</small></div>}</section>
    <section className="adm-two-panels"><article className="adm-panel" id="orders"><div className="adm-panel-heading"><div><span className="adm-panel-icon green"><Wallet size={17}/></span><div><h2>Đơn hàng gần đây</h2><p>5 giao dịch mới nhất</p></div></div></div>{recentOrders.length ? <div className="adm-list">{recentOrders.map((order) => <div className="adm-order-row" key={order._id}><div><strong>{order.orderCode}</strong><span>{order.userId?.fullName || 'Người dùng'} · {order.courseId?.title || 'Khóa học'}</span><small>{fmtDate(order.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></div><div className="adm-order-value"><b>{money(order.amount)}</b><span className={`adm-status ${order.status}`}>{statusText[order.status] || order.status}</span></div></div>)}</div> : <div className="adm-empty compact">Chưa có đơn hàng.</div>}</article>
      <article className="adm-panel" id="reviews"><div className="adm-panel-heading"><div><span className="adm-panel-icon warm"><Star size={17}/></span><div><h2>Đánh giá mới</h2><p>Phản hồi của học viên</p></div></div></div>{recentReviews.length ? <div className="adm-list">{recentReviews.map((review) => <div className="adm-review-row" key={review._id}><div className="adm-stars" aria-label={`${review.rating} trên 5 sao`}>{'★'.repeat(review.rating)}<span>{'★'.repeat(5 - review.rating)}</span></div><p>{review.comment || 'Học viên chưa viết nhận xét.'}</p><div className="adm-review-meta"><span>{review.userId?.fullName || 'Học viên'} · {review.courseId?.title || 'Khóa học'}</span><time>{fmtDate(review.createdAt)}</time></div></div>)}</div> : <div className="adm-empty compact">Chưa có đánh giá mới.</div>}</article></section>
    <section className="adm-panel adm-instructors" id="instructors"><div className="adm-panel-heading"><div><span className="adm-panel-icon purple"><GraduationCap size={17}/></span><div><h2>Giảng viên nổi bật</h2><p>Xếp theo số khóa học và học viên</p></div></div></div>{topInstructors.length ? <div className="adm-instructor-list">{topInstructors.map((instructor, index) => <article key={instructor._id}><span className={`adm-rank rank-${index + 1}`}>{index + 1}</span><span className="adm-instructor-avatar">{instructor.avatar ? <img src={instructor.avatar} alt=""/> : instructor.fullName?.slice(0, 1)}</span><div className="adm-instructor-name"><b>{instructor.fullName}</b><span>{instructor.totalCourses} khóa · {instructor.totalStudents} học viên</span></div><span className="adm-rating"><Star size={14} fill="currentColor"/>{Number(instructor.averageRating || 0).toFixed(1)}</span></article>)}</div> : <div className="adm-empty compact">Chưa có giảng viên.</div>}</section>
  </div>;
}
