import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, ChevronDown, LogOut, Menu, ReceiptText, Star, UserRound, X } from "lucide-react";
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
  const isStudent = session?.role === "student" && !session?.isInstructor;
  const accountDestination = session?.isInstructor
    ? { path: "/instructor/dashboard", label: "Quản lý" }
    : session?.role === "admin"
      ? { path: "/admin", label: "Quản lý" }
      : { path: "/profile", label: "Hồ sơ cá nhân" };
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
          <Link className={isCourses ? "home-nav-active" : ""} to="/courses" onClick={closeMenu}>Khóa học</Link>
          <Link to="/#instructors" onClick={closeMenu}>Giảng viên</Link>
          {isLoggedIn ? (
            <div className="home-auth-links home-account-menu">
              <button className="home-account-trigger" type="button" aria-expanded={accountOpen} onClick={() => setAccountOpen((open) => !open)}><span className="home-account-avatar">HV</span><span>Tài khoản</span><ChevronDown size={15} /></button>
              {accountOpen && <div className={`home-account-dropdown${isStudent ? " student-dropdown" : ""}`}>
                {isStudent ? <>
                  <Link to="/profile" onClick={() => { setAccountOpen(false); closeMenu(); }}><UserRound size={16}/>Hồ sơ cá nhân</Link>
                  <Link to="/my-courses" onClick={() => { setAccountOpen(false); closeMenu(); }}><BookOpen size={16}/>Khóa học của tôi</Link>
                  <Link to="/my-orders" onClick={() => { setAccountOpen(false); closeMenu(); }}><ReceiptText size={16}/>Đơn hàng của tôi</Link>
                  <Link to="/my-reviews" onClick={() => { setAccountOpen(false); closeMenu(); }}><Star size={16}/>Đánh giá của tôi</Link>
                  <div className="home-account-separator" role="separator" />
                  <button onClick={logout}><LogOut size={16}/>Đăng xuất</button>
                </> : <>
                  <Link to={accountDestination.path} onClick={() => { setAccountOpen(false); closeMenu(); }}>{accountDestination.label}</Link>
                  <button onClick={logout}>Đăng xuất</button>
                </>}
              </div>}
            </div>
          ) : (
            <div className="home-auth-links"><Link className="home-login-link" to="/login" onClick={closeMenu}>Đăng nhập</Link><Link className="home-login-button" to="/register" onClick={closeMenu}>Bắt đầu học <ArrowRight size={16} /></Link></div>
          )}
        </nav>
      </div>
    </header>
  );
}
