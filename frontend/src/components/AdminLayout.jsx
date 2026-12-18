import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, Bell, BookOpen, ChevronDown, CreditCard, GraduationCap, Home, Menu, MessageSquareText, Package, Settings, Users, X } from 'lucide-react';
import api from '../services/api';
import './AdminLayout.css';

const navigation = [
  { label: 'Tổng quan', to: '/admin/dashboard', icon: BarChart3 },
  { label: 'Khóa học', to: '/admin/courses', icon: BookOpen },
  { label: 'Chờ duyệt', to: '/admin/courses/pending', icon: Package, badge: true },
  { label: 'Quản lý tài khoản', to: '/admin/users', icon: Users, adminOnly: true },
  { label: 'Yêu cầu giảng viên', to: '/admin/instructor-requests', icon: GraduationCap, adminOnly: true },
  { label: 'Giảng viên', to: '/admin/dashboard#instructors', icon: GraduationCap },
  { label: 'Đơn hàng', to: '/admin/dashboard#orders', icon: Package },
  { label: 'Thanh toán', to: '/admin/dashboard#payments', icon: CreditCard },
  { label: 'Đánh giá', to: '/admin/dashboard#reviews', icon: MessageSquareText },
];

const readRole = () => {
  try { const token = localStorage.getItem('token'); const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return payload.role; }
  catch { return null; }
};

export default function AdminLayout() {
  const [pendingCount, setPendingCount] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState(readRole);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    api.get('/api/admin/courses/pending').then(({ data }) => { if (active) setPendingCount(data.data?.length || 0); }).catch(() => {});
    return () => { active = false; };
  }, [location.pathname]);

  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);
  useEffect(() => { const sync = () => setRole(readRole()); window.addEventListener('authchange', sync); window.addEventListener('storage', sync); return () => { window.removeEventListener('authchange', sync); window.removeEventListener('storage', sync); }; }, []);

  const logout = () => {
    localStorage.removeItem('token');
    window.dispatchEvent(new Event('authchange'));
    navigate('/login', { replace: true });
  };
  const submitSearch = (event) => {
    event.preventDefault();
    const value = query.trim();
    if (value) navigate(`/admin/courses?keyword=${encodeURIComponent(value)}`);
  };
  const renderItem = ({ label, to, icon: Icon, badge }) => {
    const content = <><Icon size={18}/><span>{label}</span>{badge && pendingCount > 0 && <b className="admin-nav-badge">{pendingCount}</b>}</>;
    if (to.includes('#')) return <Link key={label} to={to} className="admin-nav-item">{content}</Link>;
    return <NavLink key={label} to={to} end className={({ isActive }) => `admin-nav-item${isActive ? ' is-active' : ''}`}>{content}</NavLink>;
  };

  return <div className="admin-app-shell">
    <header className="admin-topbar">
      <button className="admin-mobile-menu" type="button" aria-label="Mở menu quản trị" onClick={() => setDrawerOpen(true)}><Menu size={21}/></button>
      <Link to="/admin/dashboard" className="admin-brand"><span className="admin-brand-mark"><GraduationCap size={19}/></span><span>CodeLearn <b>Admin</b></span></Link>
      <form className="admin-quick-search" onSubmit={submitSearch}><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm khóa học..." aria-label="Tìm khóa học"/><button type="submit">Tìm</button></form>
      <div className="admin-topbar-actions">
        <Link className="admin-notification" to="/admin/courses/pending" aria-label={`${pendingCount} khóa chờ duyệt`}><Bell size={19}/>{pendingCount > 0 && <span>{pendingCount}</span>}</Link>
        <div className="admin-account"><button type="button" onClick={() => setAccountOpen((open) => !open)} aria-expanded={accountOpen}><span className="admin-avatar">QT</span><span className="admin-account-name">Quản trị viên</span><ChevronDown size={15}/></button>{accountOpen && <div className="admin-account-menu"><Link to="/">Về trang chủ</Link><button onClick={logout}>Đăng xuất</button></div>}</div>
      </div>
    </header>
    <div className="admin-body">
      <aside className={`admin-sidebar${drawerOpen ? ' is-open' : ''}`}>
        <div className="admin-sidebar-heading"><span>QUẢN TRỊ HỆ THỐNG</span><button type="button" aria-label="Đóng menu" onClick={() => setDrawerOpen(false)}><X size={20}/></button></div>
        <nav aria-label="Điều hướng admin">{navigation.filter((item) => !item.adminOnly || role === 'admin').map(renderItem)}<div className="admin-nav-separator"/><span className="admin-nav-item is-disabled" title="Cài đặt admin chưa được bật"><Settings size={18}/><span>Cài đặt</span><small>Sắp có</small></span></nav>
        <Link className="admin-back-home" to="/"><Home size={17}/> Về trang chủ</Link>
      </aside>
      {drawerOpen && <button className="admin-drawer-backdrop" aria-label="Đóng menu" onClick={() => setDrawerOpen(false)}/>}
      <main className="admin-main-content"><Outlet/></main>
    </div>
  </div>;
}
