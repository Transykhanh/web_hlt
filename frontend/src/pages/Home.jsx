import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, BookOpen, BriefcaseBusiness, Check, Clock3,
  Code2, Database, GraduationCap, Laptop, Star, Users,
} from "lucide-react";
import api from "../services/api";
import "./Home.css";

const emptyHome = { stats: {}, categories: [], featuredCourses: [], instructors: [], reviews: [] };

const categoryIcon = (name = "") => {
  const value = name.toLowerCase();
  if (value.includes("backend") || value.includes("back-end")) return BriefcaseBusiness;
  if (value.includes("dữ liệu") || value.includes("database") || value.includes("sql")) return Database;
  if (value.includes("devops") || value.includes("công cụ")) return Code2;
  if (value.includes("ngôn ngữ") || value.includes("lập trình")) return Laptop;
  return Code2;
};

const formatPrice = (price) => price > 0
  ? new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(price)
  : "Miễn phí";

const formatCount = (count) => new Intl.NumberFormat("vi-VN").format(count || 0);

function HeroArt() {
  return (
    <div className="home-hero-art" aria-label="Minh họa học lập trình trên máy tính" role="img">
      <div className="hero-orbit hero-orbit-one" />
      <div className="hero-orbit hero-orbit-two" />
      <div className="hero-float hero-float-bracket">&lt;/&gt;</div>
      <div className="hero-float hero-float-spark">✦</div>
      <div className="hero-window">
        <div className="hero-window-bar"><i /><i /><i /><span>learn.js</span></div>
        <div className="hero-window-content">
          <div className="hero-code-lines">
            <p><span>01</span><b>const</b> future = <em>"developer"</em>;</p>
            <p><span>02</span><b>function</b> <strong>learn</strong>() &#123;</p>
            <p><span>03</span>&nbsp;&nbsp;build(<em>"your skills"</em>);</p>
            <p><span>04</span>&nbsp;&nbsp;<b>return</b> future;</p>
            <p><span>05</span>&#125;</p>
            <p><span>06</span><strong>learn</strong>(); <i className="hero-cursor" /></p>
          </div>
          <div className="hero-progress-card"><span><Check size={14} /> Bài học đầu tiên</span><b>Đã hoàn thành</b><div><i /></div></div>
        </div>
      </div>
      <div className="hero-art-caption"><span className="hero-caption-icon"><GraduationCap size={20} /></span><span><b>Học mỗi ngày</b><small>Tiến bộ từng bước</small></span><span className="hero-caption-check"><Check size={15} /></span></div>
      <div className="hero-art-dot hero-art-dot-one" /><div className="hero-art-dot hero-art-dot-two" />
    </div>
  );
}

function Home() {
  const [homeData, setHomeData] = useState(emptyHome);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function loadHome() {
      try {
        const response = await api.get("/api/home");
        const payload = response.data?.data;
        if (active && payload) setHomeData({ ...emptyHome, ...payload });
        else if (active) throw new Error("Trang chủ chưa nhận được dữ liệu tổng hợp.");
      } catch (requestError) {
        try {
          const response = await api.get("/api/courses", { params: { limit: 6 } });
          const courses = Array.isArray(response.data?.data) ? response.data.data : [];
          const categoriesById = new Map();
          courses.forEach((course) => {
            const category = course.categoryId;
            if (!category?._id) return;
            const current = categoriesById.get(category._id) || { ...category, courseCount: 0 };
            current.courseCount += 1;
            categoriesById.set(category._id, current);
          });
          if (active) setHomeData({ ...emptyHome, featuredCourses: courses, categories: [...categoriesById.values()] });
        } catch {
          if (active) setError(requestError.response?.data?.message || "Không thể tải dữ liệu trang chủ. Hãy kiểm tra backend rồi thử lại.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHome();
    return () => { active = false; };
  }, []);

  const { stats = {}, categories = [], featuredCourses = [], instructors = [], reviews = [] } = homeData;
  return (
    <div className="home-page">
      <main>
        <section className="home-hero">
          <div className="home-container home-hero-grid">
            <div className="home-hero-copy">
              <div className="home-eyebrow"><span><GraduationCap size={16} /></span> Nền tảng học lập trình cho người Việt</div>
              <h1>Học lập trình từ con số 0 <span>đến chuyên gia.</span></h1>
              <p>Học theo lộ trình rõ ràng, thực hành qua dự án và được đồng hành bởi những giảng viên tận tâm.</p>
              <div className="home-hero-actions"><Link className="home-button home-button-primary" to="/courses">Khám phá khóa học <ArrowRight size={17} /></Link><Link className="home-button home-button-outline" to="/register">Đăng ký miễn phí</Link></div>
              <div className="home-social-proof">
                <div className="home-proof-avatars"><span>H</span><span>M</span><span>A</span><span><Users size={14} /></span></div>
                <div><strong>{formatCount(stats.totalStudents)}+ học viên</strong><small><span className="home-proof-stars">★★★★★</span> {stats.averageRating ? `${Number(stats.averageRating).toFixed(1)}/5 đánh giá` : "Cùng học và tiến bộ"}</small></div>
                <div className="home-proof-divider" />
                <div className="home-proof-number"><BookOpen size={18} /><span><b>{formatCount(stats.totalCourses || featuredCourses.length)}+</b><small>khóa học</small></span></div>
              </div>
            </div>
            <HeroArt />
          </div>
          <div className="home-hero-wave" />
        </section>

        <section className="home-section home-categories-section">
          <div className="home-container">
            <div className="home-section-heading"><div><span className="home-section-kicker">BẮT ĐẦU THEO SỞ THÍCH</span><h2>Khám phá danh mục</h2><p>Chọn lĩnh vực bạn muốn chinh phục.</p></div><Link className="home-text-link" to="/courses">Tất cả danh mục <ArrowRight size={16} /></Link></div>
            <div className="home-category-grid">
              {categories.map((category) => {
                const Icon = categoryIcon(category.name);
                return <Link className="home-category-card" key={category._id} to={`/courses?categoryId=${category._id}`}><span className="home-category-icon"><Icon size={23} /></span><strong>{category.name}</strong><small>{formatCount(category.courseCount)} khóa học <ArrowRight size={14} /></small></Link>;
              })}
              {!categories.length && !loading && <p className="home-empty-note">Danh mục khóa học sẽ được cập nhật sớm.</p>}
            </div>
          </div>
        </section>

        <section className="home-section home-courses-section">
          <div className="home-container">
            <div className="home-section-heading"><div><span className="home-section-kicker">CHỌN LỘ TRÌNH CỦA BẠN</span><h2>Khóa học nổi bật</h2><p>Những khóa học giúp bạn bắt đầu và tiến xa hơn.</p></div><Link className="home-text-link" to="/courses">Xem tất cả khóa học <ArrowRight size={16} /></Link></div>
            {loading ? <div className="home-course-grid">{[1, 2, 3].map((item) => <div className="home-course-skeleton" key={item} />)}</div> : (
              <div className="home-course-grid">
                {featuredCourses.slice(0, 3).map((course) => <article className="home-course-card" key={course._id}>
                  <Link className="home-course-image-link" to={`/courses/${course._id}`} aria-label={`Xem khóa học ${course.title}`}>
                    {course.thumbnail ? <img src={course.thumbnail} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : <span className="home-course-placeholder"><Code2 size={42} /></span>}
                    <span className={`home-price-badge${course.price ? " is-paid" : ""}`}>{formatPrice(course.price)}</span>
                  </Link>
                  <div className="home-course-body">
                    <div className="home-course-chips"><span>{course.categoryId?.name || "Lập trình"}</span><span>{({ beginner: "Cơ bản", intermediate: "Trung cấp", advanced: "Nâng cao" })[course.level] || "Mọi trình độ"}</span></div>
                    <h3><Link to={`/courses/${course._id}`}>{course.title}</Link></h3>
                    <p className="home-course-description">{course.description || "Bắt đầu học và xây dựng kỹ năng lập trình của bạn."}</p>
                    <div className="home-course-meta"><span><Clock3 size={15} />{course.duration || "Tự học"}</span><span><Star size={15} fill="currentColor" />{Number(course.averageRating || 0).toFixed(1)} <small>({course.totalReviews || 0})</small></span><span><Users size={15} />{formatCount(course.studentCount)}</span></div>
                    <div className="home-course-footer"><strong>{formatPrice(course.price)}</strong><Link to={`/courses/${course._id}`}>Xem chi tiết <ArrowRight size={15} /></Link></div>
                  </div>
                </article>)}
                {!featuredCourses.length && <p className="home-empty-note">{error || "Các khóa học nổi bật sẽ sớm xuất hiện."}</p>}
              </div>
            )}
          </div>
        </section>

        <section className="home-section home-benefits-section" id="about">
          <div className="home-container">
            <div className="home-centered-heading"><span className="home-section-kicker">HỌC ĐÚNG CÁCH, TIẾN XA HƠN</span><h2>Vì sao chọn CodeLearn?</h2><p>Mọi thứ bạn cần để biến mục tiêu học lập trình thành kỹ năng thực tế.</p></div>
            <div className="home-benefit-grid">
              {[
                { icon: <GraduationCap />, title: "Lộ trình rõ ràng", text: "Đi từ nền tảng đến nâng cao theo từng bước dễ theo dõi." },
                { icon: <Users />, title: "Giảng viên tận tâm", text: "Được hướng dẫn bởi đội ngũ có kinh nghiệm thực tế." },
                { icon: <Laptop />, title: "Thực hành dự án thật", text: "Củng cố kiến thức bằng bài tập và sản phẩm cụ thể." },
                { icon: <Star />, title: "Ghi nhận tiến bộ", text: "Theo dõi hành trình học và hoàn thành từng khóa học." },
              ].map((benefit) => <article className="home-benefit-card" key={benefit.title}><span>{benefit.icon}</span><h3>{benefit.title}</h3><p>{benefit.text}</p></article>)}
            </div>
          </div>
        </section>

        {instructors.length > 0 && <section className="home-section home-instructors-section" id="instructors"><div className="home-container"><div className="home-section-heading"><div><span className="home-section-kicker">NGƯỜI ĐỒNG HÀNH</span><h2>Giảng viên tiêu biểu</h2><p>Học hỏi từ những người làm nghề và luôn sẵn lòng chia sẻ.</p></div></div><div className="home-instructor-grid">{instructors.map((instructor) => <article className="home-instructor-card" key={instructor._id}><div className="home-instructor-avatar">{instructor.avatar ? <img src={instructor.avatar} alt={instructor.fullName} loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : <span>{instructor.fullName?.slice(0, 1) || "G"}</span>}</div><h3>{instructor.fullName}</h3><p className="home-instructor-bio">{instructor.bio || "Giảng viên lập trình tại CodeLearn"}</p><div className="home-expertise">{(instructor.expertise || []).slice(0, 3).map((skill) => <span key={skill}>{skill}</span>)}</div><div className="home-instructor-stats"><span>{instructor.totalCourses || 0} khóa</span><span>{instructor.totalStudents || 0} học viên</span>{instructor.averageRating > 0 && <span><Star size={13} fill="currentColor" /> {Number(instructor.averageRating).toFixed(1)}</span>}</div><Link to={`/courses?instructorId=${instructor._id}`}>Xem khóa học <ArrowRight size={15} /></Link></article>)}</div></div></section>}

        {reviews.length > 0 && <section className="home-section home-reviews-section"><div className="home-container"><div className="home-section-heading"><div><span className="home-section-kicker">CHIA SẺ TỪ HỌC VIÊN</span><h2>Học viên nói gì?</h2><p>Những trải nghiệm thật trên hành trình học tập.</p></div></div><div className="home-review-grid">{reviews.slice(0, 3).map((review) => <article className="home-review-card" key={review._id}><div className="home-review-stars" aria-label={`${review.rating} trên 5 sao`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} size={16} fill={i < review.rating ? "currentColor" : "none"} />)}</div><blockquote>“{review.comment || "Nội dung hữu ích và dễ theo dõi."}”</blockquote><div className="home-review-author">{review.user?.avatar ? <img src={review.user.avatar} alt="" loading="lazy" /> : <span>{review.user?.fullName?.slice(0, 1) || "H"}</span>}<div><b>{review.user?.fullName || "Học viên CodeLearn"}</b><small>{review.course?.title || "Khóa học CodeLearn"}</small></div></div></article>)}</div></div></section>}

        <section className="home-final-cta"><div className="home-container home-final-cta-inner"><div><span>BẠN CÓ THỂ BẮT ĐẦU NGAY HÔM NAY</span><h2>Sẵn sàng viết dòng code đầu tiên?</h2><p>Đăng ký miễn phí và chọn khóa học phù hợp với bạn.</p></div><Link className="home-button home-button-cta" to="/register">Tạo tài khoản miễn phí <ArrowRight size={17} /></Link><div className="home-cta-decoration" aria-hidden="true">&#123; &#125;</div></div></section>
      </main>

    </div>
  );
}

export default Home;
