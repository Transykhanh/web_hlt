import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import "./SiteChrome.css";

const readSession = () => {
  try {
    const token = localStorage.getItem("token");
    if (!token) return null;
    const encoded = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
    return payload.exp && payload.exp * 1000 <= Date.now() ? null : payload;
  } catch { return null; }
};

export default function SiteHeader() {
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [session, setSession] = useState(readSession);
  const isLoggedIn = Boolean(session);
  const isHome = location.pathname === "/";
  const isCourses = location.pathname === "/courses";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const syncSession = () => setSession(readSession());
    window.addEventListener("authchange", syncSession);
    window.addEventListener("storage", syncSession);
    return () => {
      window.removeEventListener("authchange", syncSession);
      window.removeEventListener("storage", syncSession);
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const logout = () => {
    localStorage.removeItem("token");
    setSession(null);
    window.dispatchEvent(new Event("authchange"));
    setAccountOpen(false);
    closeMenu();
  };

  return (
    <header className={`home-header${scrolled ? " is-scrolled" : ""}`}>
      <div className="home-header-inner">
        <Link className="home-brand" to="/" aria-label="CodeLearn trang chủ" onClick={closeMenu}>
          <span className="home-brand-mark">&lt;/&gt;</span>Code<span>Learn</span>
        </Link>
        <button className="home-menu-toggle" type="button" aria-label={menuOpen ? "Đóng menu" : "Mở menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X size={23} /> : <Menu size={23} />}
        </button>
        <nav className={`home-nav${menuOpen ? " is-open" : ""}`} aria-label="Điều hướng chính">
          <Link className={isHome ? "home-nav-active" : ""} to="/" onClick={closeMenu}>Trang chủ</Link>
          <Link className={isCourses ? "home-nav-active" : ""} to="/courses" onClick={closeMenu}>Khóa học</Link>
          <Link to="/#instructors" onClick={closeMenu}>Giảng viên</Link>
          <Link to="/#about" onClick={closeMenu}>Về chúng tôi</Link>
          {isLoggedIn ? (
            <div className="home-auth-links home-account-menu">
              <button className="home-account-trigger" type="button" aria-expanded={accountOpen} onClick={() => setAccountOpen((open) => !open)}><span className="home-account-avatar">HV</span><span>Tài khoản</span><ChevronDown size={15} /></button>
              {accountOpen && <div className="home-account-dropdown"><Link to="/profile" onClick={() => { setAccountOpen(false); closeMenu(); }}>Hồ sơ cá nhân</Link><Link to="/my-courses" onClick={() => { setAccountOpen(false); closeMenu(); }}>Khóa học của tôi</Link><Link to="/my-orders" onClick={() => { setAccountOpen(false); closeMenu(); }}>Đơn hàng của tôi</Link>{session?.isInstructor && <Link to="/instructor/dashboard" onClick={() => { setAccountOpen(false); closeMenu(); }}>Không gian giảng viên</Link>}{session?.role === "admin" && <><Link to="/admin/courses/pending" onClick={() => { setAccountOpen(false); closeMenu(); }}>Duyệt khóa học</Link><Link to="/admin/courses" onClick={() => { setAccountOpen(false); closeMenu(); }}>Quản lý khóa học</Link></>}<button onClick={logout}>Đăng xuất</button></div>}
            </div>
          ) : (
            <div className="home-auth-links"><Link className="home-login-link" to="/login" onClick={closeMenu}>Đăng nhập</Link><Link className="home-login-button" to="/register" onClick={closeMenu}>Bắt đầu học <ArrowRight size={16} /></Link></div>
          )}
        </nav>
      </div>
    </header>
  );
}
