import { Link } from "react-router-dom";
import "./SiteChrome.css";

export default function SiteFooter() {
  return (
    <footer className="home-footer">
      <div className="home-container">
        <div className="home-footer-grid">
          <div className="home-footer-brand-column">
            <Link className="home-brand home-footer-brand" to="/"><span className="home-brand-mark">&lt;/&gt;</span>Code<span>Learn</span></Link>
            <p>Học lập trình từ con số 0. Bắt đầu hành trình của bạn cùng CodeLearn.</p>
          </div>
          <div><h3>Về chúng tôi</h3><Link to="/#about">Giới thiệu</Link><Link to="/#instructors">Đội ngũ giảng viên</Link><a href="mailto:contact@codelearn.vn">Liên hệ</a></div>
          <div><h3>Khóa học</h3><Link to="/courses">Tất cả khóa học</Link><Link to="/courses?free=true">Khóa học miễn phí</Link><Link to="/courses?free=false">Khóa học trả phí</Link></div>
          <div><h3>Hỗ trợ</h3><a href="mailto:contact@codelearn.vn">Câu hỏi thường gặp</a><a href="mailto:contact@codelearn.vn">Liên hệ hỗ trợ</a></div>
        </div>
        <div className="home-footer-bottom"><span>© {new Date().getFullYear()} CodeLearn. All rights reserved.</span><span>Học hôm nay, xây dựng ngày mai <span aria-hidden="true">♥</span></span></div>
      </div>
    </footer>
  );
}
