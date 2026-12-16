import { useEffect, useState } from "react";
import { BarChart3, BookOpen, ChevronDown, Code2, GraduationCap, Home, LogOut, Menu, Plus, Star, Users, X } from "lucide-react";
import api from "../services/api";
import Profile from "./Profile";
import "./InstructorDashboard.css";

export default function InstructorProfile() {
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [fullName, setFullName] = useState("Giảng viên");

  useEffect(() => {
    api.get("/api/users/me").then(({ data }) => setFullName(data.user?.fullName || "Giảng viên")).catch(() => {});
  }, []);

  const logout = () => {
    localStorage.removeItem("token");
    window.dispatchEvent(new Event("authchange"));
    window.location.assign("/login");
  };

  return <div className="ins-app-shell">
    <header className="ins-topbar">
      <a className="ins-brand" href="/instructor/dashboard"><span><Code2 size={18}/></span><b>Code<span>Learn</span></b><small>Giảng viên</small></a>
      <div className="ins-topbar-actions">
        <button className="ins-mobile-toggle" onClick={() => setMobileNavOpen(true)} aria-label="Mở điều hướng"><Menu size={20}/></button>
        <div className="ins-account">
          <button onClick={() => setAccountOpen((value) => !value)} aria-expanded={accountOpen} title={fullName}><span className="ins-account-avatar">{fullName.slice(0, 1) || "GV"}</span><span>{fullName}</span><ChevronDown size={15}/></button>
          {accountOpen && <div className="ins-account-menu"><a href="/instructor/profile" onClick={() => setAccountOpen(false)}>Hồ sơ giảng viên</a><a href="/">Về trang chủ</a><button onClick={logout}><LogOut size={15}/> Đăng xuất</button></div>}
        </div>
      </div>
    </header>
    <aside className={`ins-sidebar${mobileNavOpen ? " is-open" : ""}`}>
      <button className="ins-sidebar-close" onClick={() => setMobileNavOpen(false)} aria-label="Đóng menu"><X size={19}/></button>
      <div className="ins-sidebar-label">KHÔNG GIAN GIẢNG DẠY</div>
      <a href="/instructor/dashboard" onClick={() => setMobileNavOpen(false)}><BarChart3 size={17}/> Tổng quan</a>
      <a href="/instructor/courses" onClick={() => setMobileNavOpen(false)}><BookOpen size={17}/> Khóa học của tôi</a>
      <a href="/instructor/dashboard" onClick={() => setMobileNavOpen(false)}><Plus size={17}/> Tạo khóa học</a>
      <a href="/instructor/dashboard#learners" onClick={() => setMobileNavOpen(false)}><Users size={17}/> Học viên</a>
      <a href="/instructor/dashboard#reviews" onClick={() => setMobileNavOpen(false)}><Star size={17}/> Đánh giá</a>
      <a className="is-active" href="/instructor/profile" onClick={() => setMobileNavOpen(false)}><GraduationCap size={17}/> Hồ sơ giảng viên</a>
      <a className="ins-sidebar-home" href="/" onClick={() => setMobileNavOpen(false)}><Home size={17}/> Về trang chủ</a>
    </aside>
    {mobileNavOpen && <button className="ins-sidebar-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Đóng điều hướng"/>}
    <main className="instructor-page"><div className="instructor-shell"><Profile embedded /></div></main>
  </div>;
}
