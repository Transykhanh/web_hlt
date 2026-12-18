import { useEffect, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BookOpen, CalendarDays, LoaderCircle, Minus, Users, Wallet } from 'lucide-react';
import api from '../services/api';
import './AdminDashboard.css';

const money = (value) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value || 0);
const num = (value) => Number(value || 0).toLocaleString('vi-VN');
const shortDate = (date) => new Date(`${date}T00:00:00`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
const longDate = (date) => new Date(`${date}T00:00:00`).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const trimDecimal = (value) => Number(value.toFixed(1)).toString();
const compact = (value) => {
  if (value >= 1e9) return `${trimDecimal(value / 1e9)}B`;
  if (value >= 1e6) return `${trimDecimal(value / 1e6)}M`;
  if (value >= 1e3) return `${trimDecimal(value / 1e3)}K`;
  return `${value}`;
};
const CATEGORY_COLORS = ['#1d3557', '#0d9488', '#5b7db1', '#5ec4b6', '#94a3b8', '#cbd5e1'];

function niceScale(rawMax, ticks = 4) {
  const max = rawMax > 0 ? rawMax : 1e6;
  const rough = max / ticks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 3, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough);
  return { max: step * ticks, step };
}

// Monotone cubic interpolation (Fritsch–Carlson) so the curve never overshoots below zero.
function smoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  const n = points.length;
  const slopes = [];
  for (let i = 0; i < n - 1; i += 1) slopes.push((points[i + 1].y - points[i].y) / (points[i + 1].x - points[i].x));
  const tangents = points.map((_point, i) => {
    if (i === 0) return slopes[0];
    if (i === n - 1) return slopes[n - 2];
    return slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
  });
  for (let i = 0; i < n - 1; i += 1) {
    if (slopes[i] === 0) { tangents[i] = 0; tangents[i + 1] = 0; continue; }
    const a = tangents[i] / slopes[i];
    const b = tangents[i + 1] / slopes[i];
    const s = a * a + b * b;
    if (s > 9) { const tau = 3 / Math.sqrt(s); tangents[i] = tau * a * slopes[i]; tangents[i + 1] = tau * b * slopes[i]; }
  }
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[i], p1 = points[i + 1], dx = (p1.x - p0.x) / 3;
    d += ` C ${p0.x + dx} ${p0.y + tangents[i] * dx}, ${p1.x - dx} ${p1.y - tangents[i + 1] * dx}, ${p1.x} ${p1.y}`;
  }
  return d;
}

function Trend({ value, suffix = '' }) {
  if (value === undefined || value === null) return null;
  if (Number(value) === 0) return <span className="adm-trend flat"><Minus size={12} aria-hidden="true"/>Không đổi</span>;
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return <span className={`adm-trend ${up ? 'up' : 'down'}`}><Icon size={12} aria-hidden="true"/>{up ? '+' : '−'}{Math.abs(value)}{suffix}</span>;
}

function Sparkline({ values }) {
  const width = 104, height = 34;
  const max = Math.max(1, ...values);
  const points = values.map((value, i) => ({ x: (i / Math.max(1, values.length - 1)) * width, y: height - 3 - (value / max) * (height - 6) }));
  const line = smoothPath(points);
  return <svg className="adm-spark" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
    <path d={`${line} L ${width} ${height} L 0 ${height} Z`} className="adm-spark-area"/>
    <path d={line} className="adm-spark-line"/>
  </svg>;
}

function KpiCard({ id, label, value, icon: Icon, tone, trend, children }) {
  return <article id={id} className="adm-card adm-kpi">
    <header className="adm-kpi-head">
      <span className="adm-kpi-label">{label}</span>
      <span className={`adm-kpi-icon ${tone}`}><Icon size={18} aria-hidden="true"/></span>
    </header>
    <div className="adm-kpi-value"><strong>{value}</strong>{trend}</div>
    <div className="adm-kpi-foot">{children}</div>
  </article>;
}

function RevenueChart({ rows }) {
  const [active, setActive] = useState(null);
  const svgRef = useRef(null);
  const width = 720, height = 260, left = 52, right = 14, top = 16, bottom = 34;
  const innerWidth = width - left - right, innerHeight = height - top - bottom;
  const { max, step } = niceScale(Math.max(0, ...rows.map((row) => row.revenue)));
  const points = rows.map((row, i) => ({
    ...row,
    x: left + (rows.length > 1 ? i / (rows.length - 1) : 0.5) * innerWidth,
    y: top + (1 - row.revenue / max) * innerHeight,
  }));
  const line = smoothPath(points);
  const baseline = top + innerHeight;
  const area = points.length ? `${line} L ${points.at(-1).x} ${baseline} L ${points[0].x} ${baseline} Z` : '';
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_value, i) => i * step);
  const labelEvery = Math.max(1, Math.ceil(rows.length / 6));
  const lastIndex = rows.length - 1;

  if (!rows.length) return <div className="adm-empty">Chưa có dữ liệu doanh thu</div>;

  const pick = (clientX) => {
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * width;
    const index = Math.round(((x - left) / innerWidth) * lastIndex);
    setActive(Math.min(lastIndex, Math.max(0, index)));
  };
  const onKeyDown = (event) => {
    if (event.key === 'Escape') { setActive(null); return; }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    setActive((current) => {
      const from = current ?? (direction === 1 ? -1 : rows.length);
      return Math.min(lastIndex, Math.max(0, from + direction));
    });
  };
  const point = active !== null ? points[active] : null;
  const tooltipClass = point ? ['adm-tooltip', point.x / width > 0.72 && 'end', point.x / width < 0.2 && 'start', point.y / height < 0.32 && 'below'].filter(Boolean).join(' ') : '';

  return <div className="adm-chart">
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      tabIndex={0}
      aria-label="Biểu đồ doanh thu 30 ngày. Dùng phím mũi tên trái phải để xem từng ngày."
      onMouseMove={(event) => pick(event.clientX)}
      onMouseLeave={() => setActive(null)}
      onBlur={() => setActive(null)}
      onKeyDown={onKeyDown}
    >
      <defs>
        <linearGradient id="adm-revenue-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--adm-accent)" stopOpacity=".22"/>
          <stop offset="100%" stopColor="var(--adm-accent)" stopOpacity="0"/>
        </linearGradient>
      </defs>
      {ticks.map((tick) => {
        const y = top + (1 - tick / max) * innerHeight;
        return <g key={tick}>
          <line x1={left} x2={width - right} y1={y} y2={y} className={tick === 0 ? 'adm-axis' : 'adm-grid'}/>
          <text x={left - 10} y={y + 4} textAnchor="end" className="adm-chart-label">{compact(tick)}</text>
        </g>;
      })}
      {points.filter((_point, i) => (lastIndex - i) % labelEvery === 0).map((p) => <text key={p.date} x={p.x} y={height - 10} textAnchor="middle" className="adm-chart-label">{shortDate(p.date)}</text>)}
      <path d={area} fill="url(#adm-revenue-fill)"/>
      <path d={line} className="adm-chart-line"/>
      {point && <g>
        <line x1={point.x} x2={point.x} y1={top} y2={baseline} className="adm-chart-guide"/>
        <circle cx={point.x} cy={point.y} r="5" className="adm-chart-dot"/>
      </g>}
    </svg>
    <div className="sr-only" aria-live="polite">{point ? `${longDate(point.date)}: ${money(point.revenue)}, ${point.orders} đơn` : ''}</div>
    {point && <div className={tooltipClass} style={{ left: `${(point.x / width) * 100}%`, top: `${(point.y / height) * 100}%` }} aria-hidden="true">
      <span>{longDate(point.date)}</span>
      <strong>{money(point.revenue)}</strong>
      <small>{point.orders} đơn hàng</small>
    </div>}
  </div>;
}

function CategoryDonut({ rows }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const radius = 62, circumference = 2 * Math.PI * radius;
  const gap = rows.filter((row) => row.count > 0).length > 1 ? 3 : 0;
  let offset = 0;
  const arcs = rows.map((row, i) => {
    const length = total ? (row.count / total) * circumference : 0;
    const arc = { ...row, color: CATEGORY_COLORS[i % CATEGORY_COLORS.length], dash: `${Math.max(0, length - gap)} ${circumference}`, offset: -offset };
    offset += length;
    return arc;
  });

  return <div className="adm-donut-wrap">
    <div className="adm-donut">
      <svg viewBox="0 0 160 160" role="img" aria-label={`Tổng ${total} khóa học, chia theo ${rows.length} danh mục`}>
        <g transform="rotate(-90 80 80)">
          <circle cx="80" cy="80" r={radius} className="adm-donut-track"/>
          {arcs.map((arc) => arc.count > 0 && <circle key={arc.categoryId} cx="80" cy="80" r={radius} className="adm-donut-arc" stroke={arc.color} strokeDasharray={arc.dash} strokeDashoffset={arc.offset}><title>{arc.category}: {arc.count} khóa</title></circle>)}
        </g>
      </svg>
      <div className="adm-donut-center" aria-hidden="true">
        <span>Tổng cộng</span>
        <strong>{num(total)}</strong>
        <small>khóa học</small>
      </div>
    </div>
    {rows.length ? <ul className="adm-legend">
      {arcs.map((arc) => <li key={arc.categoryId}>
        <i style={{ background: arc.color }} aria-hidden="true"/>
        <span>{arc.category}</span>
        <b>{arc.count}</b>
      </li>)}
    </ul> : <p className="adm-empty">Chưa có dữ liệu danh mục</p>}
  </div>;
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api.get('/api/admin/dashboard')
      .then((response) => { if (active) setData(response.data.data); })
      .catch((err) => { if (active) setError(err.response?.data?.message || 'Không thể tải dashboard.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <div className="adm-page" aria-busy="true"><div className="adm-loading"><LoaderCircle size={18} className="adm-spin" aria-hidden="true"/>Đang tải tổng quan...</div></div>;
  if (!data) return <div className="adm-page"><div className="adm-alert" role="alert">{error || 'Không có dữ liệu dashboard.'}</div></div>;

  const { stats, revenue, coursesByCategory } = data;
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const publishedPct = stats.totalCourses ? Math.round((stats.publishedCourses / stats.totalCourses) * 100) : 0;
  const studentPct = stats.totalUsers ? (stats.totalStudents / stats.totalUsers) * 100 : 0;
  const instructorPct = stats.totalUsers ? (stats.totalInstructors / stats.totalUsers) * 100 : 0;
  const lastWeekOrders = revenue.daily.slice(-7).map((row) => row.orders);

  return <div className="adm-page">
    <header className="adm-header">
      <div>
        <h1>Tổng quan hệ thống</h1>
        <p>Tình hình khóa học, người dùng và doanh thu hôm nay.</p>
      </div>
      <time className="adm-today" dateTime={new Date().toISOString().slice(0, 10)}><CalendarDays size={15} aria-hidden="true"/>{today}</time>
    </header>

    {error && <div className="adm-alert" role="alert">{error}</div>}

    <section className="adm-kpis" aria-label="Chỉ số chính">
      <KpiCard id="courses" label="Tổng khóa học" value={num(stats.totalCourses)} icon={BookOpen} tone="primary" trend={<Trend value={stats.courseWeeklyDelta} suffix=" tuần này"/>}>
        <div className="adm-meter" role="progressbar" aria-label="Tỷ lệ khóa học đã xuất bản" aria-valuenow={publishedPct} aria-valuemin={0} aria-valuemax={100}>
          <span className="primary" style={{ width: `${publishedPct}%` }}/>
        </div>
        <p className="adm-kpi-note"><b>{num(stats.publishedCourses)}/{num(stats.totalCourses)}</b> đã xuất bản</p>
      </KpiCard>

      <KpiCard id="users" label="Người dùng" value={num(stats.totalUsers)} icon={Users} tone="accent" trend={<Trend value={stats.userWeeklyDelta} suffix=" tuần này"/>}>
        <div className="adm-meter" aria-hidden="true">
          <span className="accent" style={{ width: `${studentPct}%` }}/>
          <span className="primary" style={{ width: `${instructorPct}%` }}/>
        </div>
        <p className="adm-kpi-note adm-split">
          <span><i className="accent" aria-hidden="true"/>{num(stats.totalStudents)} học viên</span>
          <span><i className="primary" aria-hidden="true"/>{num(stats.totalInstructors)} giảng viên</span>
        </p>
      </KpiCard>

      <KpiCard id="payments" label="Đơn đã thanh toán" value={num(stats.paidOrderCount)} icon={Wallet} tone="neutral">
        <div className="adm-kpi-spark">
          <p className="adm-kpi-note">Tổng thu <b>{money(stats.totalRevenue)}</b></p>
          <Sparkline values={lastWeekOrders}/>
        </div>
        <p className="adm-kpi-hint">Số đơn 7 ngày qua</p>
      </KpiCard>
    </section>

    <section className="adm-charts">
      <article className="adm-card adm-panel" id="revenue">
        <header className="adm-panel-head">
          <div>
            <h2>Doanh thu 30 ngày</h2>
            <p>Từ các đơn đã thanh toán</p>
          </div>
          <div className="adm-revenue-total">
            <strong>{money(revenue.total)}</strong>
            <span><Trend value={revenue.growthPercent} suffix="%"/> so với 30 ngày trước</span>
          </div>
        </header>
        <RevenueChart rows={revenue.daily}/>
      </article>

      <article className="adm-card adm-panel adm-category-panel">
        <header className="adm-panel-head">
          <div>
            <h2>Khóa theo danh mục</h2>
            <p>Phân bố khóa học hiện có</p>
          </div>
        </header>
        <CategoryDonut rows={coursesByCategory}/>
      </article>
    </section>
  </div>;
}