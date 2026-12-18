import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, GraduationCap, LoaderCircle, Play, Search, Sparkles, Trophy, X } from 'lucide-react';
import api from '../services/api';
import './MyCourses.css';

const money = (value) => (value > 0 ? new Intl.NumberFormat('vi-VN').format(value) + ' ₫' : 'Miễn phí');
const isCompleted = (item) => item.status === 'completed' || Boolean(item.completedAt);
const statusKey = (item) => (item.status === 'cancelled' ? 'cancelled' : isCompleted(item) ? 'done' : item.progress?.completed > 0 ? 'learning' : 'new');
const STATUS_LABEL = { cancelled: 'Đã hủy', done: 'Hoàn thành 100%', learning: 'Đang học', new: 'Mới bắt đầu' };
const normalize = (text) => (text || '').toLocaleLowerCase('vi');
const lessonUrl = (enrollment) => {
  const id = enrollment.courseId._id;
  return enrollment.lastLessonId ? `/learn/${id}/lesson/${enrollment.lastLessonId}` : `/learn/${id}`;
};

function CourseNext({ enrollment, status }) {
  if (status === 'cancelled') {
    return <p className="my-course-next cancelled-note"><i><Clock3 size={14} /></i><span>Đăng ký lại để tiếp tục học.</span></p>;
  }
  if (status === 'done') {
    const date = enrollment.completedAt || enrollment.updatedAt;
    return <p className="my-course-next is-done"><i><CheckCircle2 size={14} /></i><span>Hoàn thành{date ? ` ngày ${new Date(date).toLocaleDateString('vi-VN')}` : ''}</span></p>;
  }
  if (enrollment.nextLesson) {
    return <p className="my-course-next"><i><Play size={12} fill="currentColor" /></i><span>Bài tiếp theo: <b>{enrollment.nextLesson.title}</b></span></p>;
  }
  return <p className="my-course-next cancelled-note"><i><Clock3 size={14} /></i><span>Khóa học chưa có bài học</span></p>;
}

function CourseCard({ enrollment, onCancel, cancelling }) {
  const course = enrollment.courseId;
  const status = statusKey(enrollment);
  const percent = enrollment.progress?.percent || 0;
  const continueUrl = lessonUrl(enrollment);
  const isFree = Number(course.price || 0) === 0;
  const progressClass = status === 'done' ? 'is-done' : percent > 0 ? 'is-learning' : '';

  return (
    <article className="my-course-card">
      <Link className="my-course-image" to={continueUrl} aria-label={`Vào học ${course.title}`}>
        {course.thumbnail
          ? <img src={course.thumbnail} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
          : <span><BookOpen size={34} /></span>}
        <b className={`my-course-badge ${status}`}>{STATUS_LABEL[status]}</b>
      </Link>

      <div className="my-course-body">
        <div className="my-course-head">
          <Link className="my-course-title" to={continueUrl}>{course.title}</Link>
          <span className={`my-course-price ${isFree ? 'free' : 'paid'}`}>{money(course.price)}</span>
        </div>

        <div className="my-course-instructor">
          <span className="my-instructor-avatar">
            {enrollment.instructor?.avatar
              ? <img src={enrollment.instructor.avatar} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
              : enrollment.instructor?.fullName?.slice(0, 1) || <GraduationCap size={13} />}
          </span>
          <span>{enrollment.instructor?.fullName || 'Giảng viên'}</span>
        </div>

        <div className="my-course-progress-wrap">
          <div className="my-course-progress-label">
            <span>{enrollment.progress?.completed || 0}/{enrollment.progress?.total || 0} bài học</span>
            <b>{percent}%</b>
          </div>
          <div className={`my-course-progress ${progressClass}`} role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`Tiến độ ${course.title}`}>
            <span style={{ width: `${percent}%` }} />
          </div>
        </div>

        <CourseNext enrollment={enrollment} status={status} />

        <div className="my-course-actions">
          {status === 'cancelled' ? (
            <Link className="my-course-primary" to={`/courses/${course._id}`}>Đăng ký lại</Link>
          ) : (
            <>
              <Link className="my-course-primary" to={continueUrl}>
                {status === 'done' ? <><Trophy size={15} /> Ôn lại</> : <><Play size={15} />{percent > 0 ? 'Học tiếp' : 'Bắt đầu học'}</>}
              </Link>
              <Link className="my-course-secondary" to={`/courses/${course._id}`}>Xem khóa</Link>
              {isFree && (
                <button className="my-course-cancel" type="button" disabled={cancelling} onClick={() => onCancel(enrollment)} aria-label={`Hủy đăng ký ${course.title}`}>
                  {cancelling ? <LoaderCircle size={13} className="my-cancel-spin" /> : <X size={13} />} Hủy
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function ContinueCard({ enrollment }) {
  const course = enrollment.courseId;
  const url = lessonUrl(enrollment);
  return (
    <section className="my-continue-section" aria-labelledby="continue-title">
      <h2 id="continue-title"><Play size={17} /> Tiếp tục học</h2>
      <article className="my-continue-card">
        <Link className="my-continue-image" to={url} aria-label={`Học tiếp ${course.title}`}>
          {course.thumbnail ? <img src={course.thumbnail} alt="" /> : <span><BookOpen size={40} /></span>}
        </Link>
        <div className="my-continue-info">
          <span className="my-continue-kicker">BẠN ĐANG HỌC DỞ</span>
          <h3>{course.title}</h3>
          <p>Giảng viên: {enrollment.instructor?.fullName || 'Giảng viên'}</p>
          <div className="my-continue-progress">
            <span><i style={{ width: `${enrollment.progress.percent}%` }} /></span>
            <b>{enrollment.progress.completed}/{enrollment.progress.total} bài · {enrollment.progress.percent}%</b>
          </div>
          <p className="my-course-next"><i><Play size={12} fill="currentColor" /></i><span>Bài tiếp theo: <b>{enrollment.nextLesson?.title || 'Tiếp tục khóa học'}</b></span></p>
          <div className="my-continue-actions">
            <Link className="my-course-primary" to={url}><Play size={15} /> Học tiếp</Link>
            <Link className="my-course-secondary" to={`/courses/${course._id}`}>Xem khóa</Link>
          </div>
        </div>
      </article>
    </section>
  );
}

const STAT_ITEMS = [
  ['totalCourses', 'Tổng khóa học', 'navy', BookOpen, ''],
  ['completedCourses', 'Hoàn thành', 'green', CheckCircle2, ''],
  ['inProgressCourses', 'Đang học', 'amber', Clock3, ''],
  ['overallPercent', 'Tiến độ chung', 'coral', Sparkles, '%'],
];

const SORTERS = {
  recent: (a, b) => new Date(b.lastViewedAt || b.enrolledAt) - new Date(a.lastViewedAt || a.enrolledAt),
  progress: (a, b) => (b.progress?.percent || 0) - (a.progress?.percent || 0),
  name: (a, b) => (a.courseId?.title || '').localeCompare(b.courseId?.title || '', 'vi'),
};

export default function MyCourses() {
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState([]);
  const [stats, setStats] = useState({ totalCourses: 0, completedCourses: 0, inProgressCourses: 0, overallPercent: 0 });
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancellingId, setCancellingId] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try {
      const { data } = await api.get('/api/enrollments/me/all');
      setEnrollments(data.data || []);
      if (data.stats) setStats(data.stats);
    } catch (requestError) {
      if (requestError.response?.status === 401) navigate(`/login?redirect=${encodeURIComponent('/my-courses')}`, { replace: true });
      else setError(requestError.response?.data?.message || 'Không thể tải danh sách khóa học.');
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!localStorage.getItem('token')) { navigate(`/login?redirect=${encodeURIComponent('/my-courses')}`, { replace: true }); return; }
    load();
  }, [navigate]);

  const activeEnrollments = useMemo(() => enrollments.filter((item) => item.status !== 'cancelled'), [enrollments]);
  const counts = useMemo(() => ({
    all: activeEnrollments.length,
    active: activeEnrollments.filter((item) => item.status === 'active' && !isCompleted(item)).length,
    completed: activeEnrollments.filter(isCompleted).length,
    cancelled: enrollments.length - activeEnrollments.length,
  }), [activeEnrollments, enrollments]);

  const visible = useMemo(() => {
    const query = normalize(keyword.trim());
    const source = filter === 'cancelled' ? enrollments.filter((item) => item.status === 'cancelled') : activeEnrollments;
    return source
      .filter((item) => filter === 'all' || filter === 'cancelled'
        || (filter === 'active' && item.status === 'active' && !isCompleted(item))
        || (filter === 'completed' && isCompleted(item)))
      .filter((item) => normalize(item.courseId?.title).includes(query))
      .sort(SORTERS[sort]);
  }, [activeEnrollments, enrollments, filter, keyword, sort]);

  const continueCourse = useMemo(() => activeEnrollments
    .filter((item) => item.status === 'active' && item.progress?.percent > 0)
    .sort(SORTERS.recent)[0], [activeEnrollments]);
  const hasCompleted = stats.completedCourses > 0 || counts.completed > 0;

  const cancelEnrollment = async (enrollment) => {
    const course = enrollment.courseId;
    if (!window.confirm(`Bạn có chắc muốn hủy đăng ký khóa học miễn phí “${course.title}”? Tiến độ hiện tại sẽ được lưu nếu bạn đăng ký lại sau.`)) return;
    setCancellingId(enrollment._id); setError(''); setNotice('');
    try {
      await api.delete(`/api/enrollments/${course._id}`);
      await load();
      setNotice(`Đã hủy đăng ký khóa học “${course.title}”.`);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Không thể hủy đăng ký khóa học.'); }
    finally { setCancellingId(''); }
  };

  if (!localStorage.getItem('token')) return null;

  const tabs = [['all', 'Tất cả', counts.all], ['active', 'Đang học', counts.active], ['completed', 'Hoàn thành', counts.completed], ['cancelled', 'Đã hủy', counts.cancelled]];

  return (
    <main className="my-courses-page">
      <div className="my-courses-shell">
        <header className="my-courses-hero">
          <div>
            <h1>Khóa học của tôi</h1>
            <p>Theo dõi tiến độ và tiếp tục hành trình học tập của bạn.</p>
          </div>
          <Link to="/courses" className="my-explore-button">Khám phá khóa học <ArrowRight size={16} /></Link>
        </header>

        {notice && (
          <div className="my-courses-notice" role="status">
            <CheckCircle2 size={16} />{notice}
            <button type="button" onClick={() => setNotice('')} aria-label="Đóng thông báo"><X size={15} /></button>
          </div>
        )}

        <section className="my-course-stats" aria-label="Thống kê học tập">
          {STAT_ITEMS.map(([key, label, tone, Icon, suffix]) => (
            <article key={key}>
              <span className={`stat-icon ${tone}`}><Icon /></span>
              <div><b>{stats[key] || 0}{suffix}</b><small>{label}</small></div>
            </article>
          ))}
        </section>

        <section className="my-course-toolbar">
          <div className="my-course-tabs" role="tablist" aria-label="Lọc khóa học">
            {tabs.map(([key, label, count]) => (
              <button key={key} type="button" role="tab" aria-selected={filter === key} className={filter === key ? 'is-active' : ''} onClick={() => setFilter(key)}>
                {label} <span>{count}</span>
              </button>
            ))}
          </div>
          <div className="my-course-filters">
            <label className="my-course-search">
              <Search size={18} />
              <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Tìm khóa học..." aria-label="Tìm khóa học" />
              {keyword && <button type="button" onClick={() => setKeyword('')} aria-label="Xóa tìm kiếm">×</button>}
            </label>
            <label className="my-course-sort">
              <span>Sắp xếp:</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sắp xếp khóa học">
                <option value="recent">Mới nhất</option>
                <option value="progress">Tiến độ cao</option>
                <option value="name">Tên A–Z</option>
              </select>
            </label>
          </div>
        </section>

        {error && <div className="my-courses-error" role="alert"><span>{error}</span><button type="button" onClick={load}>Thử lại</button></div>}

        {loading ? (
          <section className="my-course-grid" aria-label="Đang tải khóa học" aria-busy="true">
            {[1, 2, 3].map((item) => <div className="my-course-skeleton" key={item}><span /><div><i /><i /><i /></div></div>)}
          </section>
        ) : !error && enrollments.length === 0 ? (
          <section className="my-courses-empty">
            <span><BookOpen size={32} /></span>
            <h2>Bạn chưa đăng ký khóa học nào</h2>
            <p>Hãy khám phá các khóa học chất lượng và bắt đầu hành trình học tập của bạn.</p>
            <Link to="/courses">Khám phá khóa học ngay <ArrowRight size={16} /></Link>
          </section>
        ) : !error && (
          <>
            {continueCourse && filter === 'all' && !keyword && <ContinueCard enrollment={continueCourse} />}
            {visible.length ? (
              <section className="my-course-grid" aria-label="Danh sách khóa học">
                {visible.map((enrollment) => <CourseCard key={enrollment._id} enrollment={enrollment} onCancel={cancelEnrollment} cancelling={cancellingId === enrollment._id} />)}
              </section>
            ) : (
              <section className="my-courses-empty compact">
                <span><Search size={27} /></span>
                <h2>Không tìm thấy khóa học phù hợp</h2>
                <p>Thử đổi từ khóa tìm kiếm hoặc bộ lọc.</p>
              </section>
            )}
            {hasCompleted && (
              <aside className="my-learning-suggestion">
                <span><Trophy size={20} /></span>
                <div>
                  <b>Bạn đã hoàn thành {stats.completedCourses || counts.completed} khóa học!</b>
                  <p>Khám phá khóa học mới để tiếp tục phát triển kỹ năng.</p>
                </div>
                <Link to="/courses">Khám phá khóa học <ArrowRight size={15} /></Link>
              </aside>
            )}
          </>
        )}
      </div>
    </main>
  );
}