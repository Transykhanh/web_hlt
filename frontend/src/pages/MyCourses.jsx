import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Clock3, GraduationCap, LoaderCircle, Play, Search, Sparkles, Trophy, X } from 'lucide-react';
import api from '../services/api';
import './MyCourses.css';

const money = (value) => value > 0 ? new Intl.NumberFormat('vi-VN').format(value) + ' ₫' : 'Miễn phí';
const statusLabel = (enrollment) => enrollment.status === 'cancelled' ? 'Đã hủy' : enrollment.status === 'completed' ? 'Hoàn thành' : enrollment.progress?.completed > 0 ? 'Đang học' : 'Mới bắt đầu';

function CourseCard({ enrollment, onCancel, cancelling }) {
  const course = enrollment.courseId;
  const percent = enrollment.progress?.percent || 0;
  const firstLesson = enrollment.lastLessonId;
  const continueUrl = firstLesson ? `/learn/${course._id}/lesson/${firstLesson}` : `/learn/${course._id}`;
  const completeDate = enrollment.completedAt || (enrollment.status === 'completed' ? enrollment.updatedAt : null);
  return <article className="my-course-card">
    <Link className="my-course-image" to={continueUrl} aria-label={`Vào học ${course.title}`}>
      {course.thumbnail ? <img src={course.thumbnail} alt=""/> : <span><BookOpen size={34}/></span>}
      <b className={`my-course-badge ${enrollment.status === 'cancelled' ? 'cancelled' : enrollment.status === 'completed' ? 'done' : percent > 0 ? 'learning' : 'new'}`}>{statusLabel(enrollment)}</b>
    </Link>
    <div className="my-course-body">
      <Link className="my-course-title" to={continueUrl}>{course.title}</Link>
      <div className="my-course-instructor"><span className="my-instructor-avatar">{enrollment.instructor?.avatar ? <img src={enrollment.instructor.avatar} alt=""/> : enrollment.instructor?.fullName?.slice(0, 1) || <GraduationCap size={13}/>}</span><span>{enrollment.instructor?.fullName || 'Giảng viên'}</span><i>·</i><span>{money(course.price)}</span></div>
      <div className="my-course-progress-label"><span>{enrollment.progress?.completed || 0}/{enrollment.progress?.total || 0} bài học</span><b>{percent}%</b></div>
      <div className="my-course-progress"><span style={{ width: `${percent}%` }}/></div>
      {enrollment.status === 'cancelled' ? <p className="my-course-next cancelled-note"><Clock3 size={14}/> Đăng ký khóa học để tiếp tục.</p> : enrollment.status === 'completed' ? <p className="my-course-next"><CheckCircle2 size={14}/> Hoàn thành{completeDate ? ` ngày ${new Date(completeDate).toLocaleDateString('vi-VN')}` : ''}</p> : enrollment.nextLesson ? <p className="my-course-next"><Play size={13}/> Bài tiếp theo: <b>{enrollment.nextLesson.title}</b></p> : <p className="my-course-next"><Clock3 size={13}/> Khóa học chưa có bài học</p>}
      <div className="my-course-actions">{enrollment.status === 'cancelled' ? <Link className="my-course-primary" to={`/courses/${course._id}`}>Đăng ký lại</Link> : enrollment.status === 'completed' ? <Link className="my-course-primary" to={continueUrl}><Trophy size={15}/> Ôn lại</Link> : <Link className="my-course-primary" to={continueUrl}><Play size={15}/>{percent > 0 ? 'Học tiếp' : 'Bắt đầu học'}</Link>}{enrollment.status !== 'cancelled' && <Link className="my-course-secondary" to={`/courses/${course._id}`}>Xem khóa</Link>}{enrollment.status !== 'cancelled' && Number(course.price || 0) === 0 && <button className="my-course-cancel" type="button" disabled={cancelling} onClick={() => onCancel(enrollment)}>{cancelling ? <LoaderCircle size={13} className="my-cancel-spin"/> : <X size={13}/>} Hủy khóa</button>}</div>
    </div>
  </article>;
}

export default function MyCourses() {
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState([]);
  const [stats, setStats] = useState({ totalCourses: 0, completedCourses: 0, inProgressCourses: 0, overallPercent: 0 });
  const [filter, setFilter] = useState('all');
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
      setStats(data.stats || stats);
    } catch (requestError) {
      if (requestError.response?.status === 401) navigate(`/login?redirect=${encodeURIComponent('/my-courses')}`, { replace: true });
      else setError(requestError.response?.data?.message || 'Không thể tải danh sách khóa học.');
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!localStorage.getItem('token')) { navigate(`/login?redirect=${encodeURIComponent('/my-courses')}`, { replace: true }); return; }
    load();
  }, [navigate]);

  const activeEnrollments = enrollments.filter((item) => item.status !== 'cancelled');
  const counts = {
    all: activeEnrollments.length,
    active: activeEnrollments.filter((item) => item.status === 'active').length,
    completed: activeEnrollments.filter((item) => item.status === 'completed' || item.completedAt).length,
    cancelled: enrollments.filter((item) => item.status === 'cancelled').length,
  };
  const visible = useMemo(() => activeEnrollments.filter((item) => {
    const completed = item.status === 'completed' || Boolean(item.completedAt);
    const tabMatch = filter === 'all' || (filter === 'active' && item.status === 'active' && !completed) || (filter === 'completed' && completed);
    return tabMatch && (item.courseId?.title || '').toLocaleLowerCase('vi').includes(keyword.trim().toLocaleLowerCase('vi'));
  }).concat(filter === 'cancelled' ? enrollments.filter((item) => item.status === 'cancelled' && (item.courseId?.title || '').toLocaleLowerCase('vi').includes(keyword.trim().toLocaleLowerCase('vi'))) : []), [activeEnrollments, enrollments, filter, keyword]);
  const continueCourse = useMemo(() => activeEnrollments.filter((item) => item.status === 'active' && item.progress?.percent > 0).sort((a, b) => new Date(b.lastViewedAt || b.enrolledAt) - new Date(a.lastViewedAt || a.enrolledAt))[0], [activeEnrollments]);
  const hasCompleted = stats.completedCourses > 0 || activeEnrollments.some((item) => item.status === 'completed');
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
  return <main className="my-courses-page"><div className="my-courses-shell">
    <header className="my-courses-hero"><div><span className="my-courses-eyebrow"><BookOpen size={15}/> KHÔNG GIAN HỌC TẬP</span><h1>Khóa học của tôi</h1><p>Tiếp tục hành trình học tập của bạn.</p></div><Link to="/courses" className="my-explore-button">Khám phá khóa học <ArrowRight size={16}/></Link></header>
    {notice && <div className="my-courses-notice" role="status"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice('')} aria-label="Đóng"><X size={15}/></button></div>}
    <section className="my-course-stats"><article><span className="stat-icon navy"><BookOpen/></span><div><b>{stats.totalCourses || 0}</b><small>Tổng khóa</small></div></article><article><span className="stat-icon green"><CheckCircle2/></span><div><b>{stats.completedCourses || 0}</b><small>Hoàn thành</small></div></article><article><span className="stat-icon amber"><Clock3/></span><div><b>{stats.inProgressCourses || 0}</b><small>Đang học</small></div></article><article><span className="stat-icon coral"><Sparkles/></span><div><b>{stats.overallPercent || 0}%</b><small>Tiến độ chung</small></div></article></section>
    <section className="my-course-toolbar"><div className="my-course-tabs" role="tablist" aria-label="Lọc khóa học">{[['all',`Tất cả (${counts.all})`],['active',`Đang học (${counts.active})`],['completed',`Hoàn thành (${counts.completed})`],['cancelled',`Đã hủy (${counts.cancelled})`]].map(([key,label])=><button key={key} role="tab" aria-selected={filter===key} className={filter===key?'is-active':''} onClick={()=>setFilter(key)}>{label}</button>)}</div><label className="my-course-search"><Search size={17}/><input value={keyword} onChange={(event)=>setKeyword(event.target.value)} placeholder="Tìm khóa học..." aria-label="Tìm khóa học"/>{keyword && <button onClick={()=>setKeyword('')} aria-label="Xóa tìm kiếm">×</button>}</label></section>
    {error && <div className="my-courses-error" role="alert"><span>{error}</span><button onClick={load}>Thử lại</button></div>}
    {loading ? <section className="my-course-grid" aria-label="Đang tải khóa học">{[1,2,3].map((item)=><div className="my-course-skeleton" key={item}><span/><div><i/><i/><i/></div></div>)}</section> : !error && enrollments.length === 0 ? <section className="my-courses-empty"><span><BookOpen size={32}/></span><h2>Bạn chưa đăng ký khóa học nào</h2><p>Hãy khám phá các khóa học chất lượng và bắt đầu hành trình học tập của bạn.</p><Link to="/courses">Khám phá khóa học <ArrowRight size={16}/></Link></section> : !error && <>
      {continueCourse && filter === 'all' && !keyword && <section className="my-continue-section"><header><h2><Play size={17}/> Tiếp tục học</h2></header><article className="my-continue-card"><Link className="my-continue-image" to={`/learn/${continueCourse.courseId._id}/lesson/${continueCourse.lastLessonId || ''}`}>{continueCourse.courseId.thumbnail ? <img src={continueCourse.courseId.thumbnail} alt=""/> : <span><BookOpen size={40}/></span>}</Link><div className="my-continue-info"><span className="my-continue-kicker">BẠN ĐANG HỌC DỞ</span><h3>{continueCourse.courseId.title}</h3><p>Giảng viên: {continueCourse.instructor?.fullName || 'Giảng viên'}</p><div className="my-continue-progress"><span><i style={{width:`${continueCourse.progress.percent}%`}}/></span><b>{continueCourse.progress.completed}/{continueCourse.progress.total} bài · {continueCourse.progress.percent}%</b></div><p className="my-continue-next">Bài tiếp theo: <b>{continueCourse.nextLesson?.title || 'Tiếp tục khóa học'}</b></p><div><Link className="my-course-primary" to={`/learn/${continueCourse.courseId._id}/lesson/${continueCourse.lastLessonId || ''}`}><Play size={15}/> Học tiếp</Link><Link className="my-course-secondary" to={`/courses/${continueCourse.courseId._id}`}>Xem khóa</Link></div></div></article></section>}
      {visible.length ? <section className="my-course-grid">{visible.map((enrollment)=><CourseCard key={enrollment._id} enrollment={enrollment} onCancel={cancelEnrollment} cancelling={cancellingId===enrollment._id}/>)}</section> : <section className="my-courses-empty compact"><span><Search size={27}/></span><h2>Không tìm thấy khóa học phù hợp</h2><p>Thử đổi từ khóa tìm kiếm hoặc bộ lọc.</p></section>}
      {hasCompleted && <aside className="my-learning-suggestion"><span><Sparkles size={20}/></span><div><b>Bạn đã hoàn thành {stats.completedCourses || 1} khóa học!</b><p>Khám phá khóa học mới để tiếp tục phát triển kỹ năng.</p></div><Link to="/courses">Khám phá khóa học <ArrowRight size={15}/></Link></aside>}
    </>}
  </div></main>;
}
