import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown, ChevronRight, Clipboard, Clock3, Code2, Download, GraduationCap, LogOut, Menu, PlayCircle, Trophy, Video, X } from 'lucide-react';
import api from '../services/api';
import './Learn.css';

const flatten = (chapters = []) => chapters.flatMap((chapter) => (chapter.lessons || []).map((lesson) => ({ ...lesson, chapterId: chapter._id, chapterTitle: chapter.title })));
const getVideoEmbed = (url = '') => {
  const youtube = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
};
const attachmentDownloadUrl = (attachment) => {
  const url = attachment.downloadUrl || attachment.url || '';
  if (!url.includes('/raw/upload/')) return url;
  const filename = (attachment.name || 'tai-lieu.pdf').split(/[\\/]/).pop().replace(/[^\w.-]/g, '_');
  const downloadName = filename.replace(/\.[^.]+$/, '') || 'tai-lieu';
  const baseUrl = url.replace(/\/fl_attachment:[^/]+(?=\/)/, '');
  return baseUrl.replace('/raw/upload/', `/raw/upload/fl_attachment:${downloadName}/`);
};

export default function Learn() {
  const { courseId, lessonId } = useParams();
  const navigate = useNavigate();
  const [outline, setOutline] = useState(null);
  const [lesson, setLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState({});
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showCompletion, setShowCompletion] = useState(false);

  const lessons = useMemo(() => flatten(outline?.chapters), [outline]);
  const currentIndex = lessons.findIndex((item) => item._id === lessonId);
  const activeLesson = currentIndex >= 0 ? lessons[currentIndex] : null;

  const loadOutline = useCallback(async () => {
    const { data } = await api.get(`/api/courses/${courseId}/learn`);
    return data.data;
  }, [courseId]);

  useEffect(() => {
    let alive = true;
    if (!localStorage.getItem('token')) {
      navigate(`/login?redirect=${encodeURIComponent(`/learn/${courseId}`)}`, { replace: true });
      return () => { alive = false; };
    }
    setLoading(true);
    loadOutline().then((data) => {
      if (!alive) return;
      setOutline(data);
      setExpanded(Object.fromEntries((data.chapters || []).map((chapter) => [chapter._id, (chapter.lessons || []).some((item) => item._id === (lessonId || data.lastLessonId))])));
      if (!lessonId) {
        const target = data.lastLessonId || flatten(data.chapters)[0]?._id;
        if (target) navigate(`/learn/${courseId}/lesson/${target}`, { replace: true });
      }
    }).catch((requestError) => {
      if (!alive) return;
      if (requestError.response?.status === 401) navigate(`/login?redirect=${encodeURIComponent(`/learn/${courseId}`)}`, { replace: true });
      else if (requestError.response?.status === 403) navigate(`/courses/${courseId}`, { replace: true });
      else setError(requestError.response?.data?.message || 'Không thể tải nội dung khóa học.');
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [courseId, lessonId, loadOutline, navigate]);

  useEffect(() => {
    let alive = true;
    if (!lessonId) { setLesson(null); return () => { alive = false; }; }
    setLessonLoading(true);
    setError('');
    api.get(`/api/lessons/${lessonId}/content`).then(({ data }) => {
      if (alive) setLesson(data.data);
    }).catch((requestError) => {
      if (alive) setError(requestError.response?.data?.message || 'Không thể tải bài học.');
    }).finally(() => { if (alive) setLessonLoading(false); });
    api.post('/api/lesson-progress/touch', { lessonId }).then(() => {
      if (alive) loadOutline().then(setOutline).catch(() => {});
    }).catch(() => {});
    return () => { alive = false; };
  }, [lessonId, loadOutline]);

  useEffect(() => { setSidebarOpen(false); setNotice(''); }, [lessonId]);

  const locked = (item) => {
    if (item.isPreview) return false;
    const index = lessons.findIndex((candidate) => candidate._id === item._id);
    return index > 0 && !lessons[index - 1].completed;
  };
  const selectLesson = (item) => {
    if (locked(item)) { setNotice('Hoàn thành bài trước để mở khóa bài này.'); return; }
    navigate(`/learn/${courseId}/lesson/${item._id}`);
  };
  const markComplete = async () => {
    if (!lesson || busy) return;
    setBusy(true);
    try {
      await api.post('/api/lesson-progress', { lessonId: lesson._id });
      const data = await loadOutline();
      setOutline(data);
      setNotice('Đã đánh dấu bài học hoàn thành.');
      if (currentIndex === lessons.length - 1) setShowCompletion(true);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Không thể cập nhật tiến độ.'); }
    finally { setBusy(false); }
  };
  const copyCode = async () => {
    try { await navigator.clipboard.writeText(lesson.codeExample); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch { setNotice('Trình duyệt không cho phép sao chép tự động.'); }
  };
  const logout = () => { localStorage.removeItem('token'); window.dispatchEvent(new Event('authchange')); navigate('/login', { replace: true }); };

  if (loading) return <main className="learn-state"><span className="learn-spinner"/>Đang tải khóa học…</main>;
  if (!outline) return <main className="learn-state"><p>{error || 'Không tìm thấy khóa học.'}</p><Link to={`/courses/${courseId}`}>Quay lại khóa học</Link></main>;
  const percent = outline.progress?.percent || 0;
  const currentDone = Boolean(activeLesson?.completed);
  const nextLesson = currentIndex >= 0 ? lessons[currentIndex + 1] : null;
  const embedUrl = getVideoEmbed(lesson?.videoUrl);

  return <div className="learn-shell">
    <header className="learn-header">
      <button className="learn-menu-toggle" aria-label="Mở danh sách bài học" onClick={() => setSidebarOpen(true)}><Menu size={21}/></button>
      <Link className="learn-brand" to="/"><span><Code2 size={18}/></span><b>Code<span>Learn</span></b></Link>
      <Link className="learn-back" to={`/courses/${courseId}`}><ArrowLeft size={16}/><span>Về khóa học</span></Link>
      <h1 title={outline.course.title}>{outline.course.title}</h1>
      <div className="learn-progress-top"><div className="learn-progress-track"><span style={{ width: `${percent}%` }}/></div><b>{percent}%</b></div>
      <div className="learn-profile"><button onClick={() => setAccountOpen((value) => !value)} aria-expanded={accountOpen}><span className="learn-avatar">HV</span><ChevronDown size={15}/></button>{accountOpen && <div className="learn-account-menu"><Link to="/">Trang chủ</Link><button onClick={logout}><LogOut size={15}/>Đăng xuất</button></div>}</div>
    </header>
    <div className="learn-workspace">
      <aside className={`learn-sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <div className="learn-sidebar-title"><div><BookOpen size={18}/><b>Nội dung khóa học</b></div><button className="learn-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Đóng danh sách"><X size={20}/></button></div>
        <div className="learn-sidebar-progress"><div><span>Tiến độ học tập</span><b>{outline.progress.completed}/{outline.progress.total} bài</b></div><div className="learn-progress-track"><span style={{ width: `${percent}%` }}/></div></div>
        <div className="learn-chapters">{outline.chapters.map((chapter, chapterIndex) => {
          const count = chapter.lessons.filter((item) => item.completed).length;
          const isOpen = Boolean(expanded[chapter._id]);
          return <section className="learn-chapter" key={chapter._id}><button className="learn-chapter-toggle" onClick={() => setExpanded((value) => ({ ...value, [chapter._id]: !value[chapter._id] }))} aria-expanded={isOpen}><span>{isOpen ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}<b>Chương {chapterIndex + 1}: {chapter.title}</b></span><small>{count}/{chapter.lessons.length}</small></button>{isOpen && <div className="learn-lesson-list">{chapter.lessons.map((item) => {
            const isLocked = locked(item);
            const isCurrent = item._id === lessonId;
            return <button key={item._id} className={`learn-lesson-item${isCurrent ? ' is-current' : ''}${isLocked ? ' is-locked' : ''}`} onClick={() => selectLesson(item)} title={isLocked ? 'Hoàn thành bài trước để mở khóa' : item.title}><span className="learn-lesson-state">{item.completed ? <CheckCircle2 size={16}/> : isLocked ? <span className="learn-lock">•</span> : isCurrent ? <PlayCircle size={16}/> : <PlayCircle size={16}/>}</span><span className="learn-lesson-title">{item.title}</span>{item.isPreview && <small className="learn-preview-tag">Thử</small>}</button>;
          })}</div>}</section>;
        })}</div>
        <div className="learn-sidebar-footer"><GraduationCap size={17}/><span>Học từng bước, vững từng kỹ năng.</span></div>
      </aside>
      {sidebarOpen && <button className="learn-sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Đóng danh sách bài học"/>}
      <main className="learn-main">
        {!lessonId && <div className="learn-empty-welcome"><span><BookOpen size={28}/></span><h2>Bắt đầu hành trình học tập</h2><p>Chọn bài học trong danh sách để tiếp tục.</p></div>}
        {(error || notice) && <div className={`learn-message${error ? ' is-error' : ''}`} role={error ? 'alert' : 'status'}>{error || notice}<button onClick={() => { setError(''); setNotice(''); }} aria-label="Đóng thông báo"><X size={16}/></button></div>}
        {lessonLoading ? <div className="learn-content-loading"><span className="learn-spinner"/>Đang tải bài học…</div> : lesson && <>
          <div className="learn-lesson-heading"><div className="learn-breadcrumb">Bài {currentIndex + 1} / {lessons.length}<span>·</span>{activeLesson?.chapterTitle}</div><h2>{lesson.title}</h2><div className="learn-lesson-meta"><span><Clock3 size={15}/> Bài học</span>{lesson.isPreview && <b className="learn-preview-pill">Học thử</b>}{currentDone && <b className="learn-complete-pill"><Check size={14}/> Đã hoàn thành</b>}</div></div>
          {lesson.videoUrl && <section className="learn-video-wrap">{embedUrl ? <iframe src={embedUrl} title={`Video: ${lesson.title}`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/> : <video controls src={lesson.videoUrl}>Trình duyệt không hỗ trợ phát video.</video>}</section>}
          <article className="learn-lesson-content"><h3><BookOpen size={19}/> Nội dung bài học</h3>{lesson.content ? <div className="learn-prose">{lesson.content.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div> : <p className="learn-muted">Bài học chưa có nội dung văn bản.</p>}
            {lesson.codeExample && <section className="learn-code-section"><h3><Code2 size={18}/> Ví dụ code</h3><div className="learn-code"><button onClick={copyCode}><Clipboard size={14}/>{copied ? 'Đã sao chép' : 'Sao chép'}</button><pre><code>{lesson.codeExample}</code></pre></div></section>}
            {lesson.attachments?.length > 0 && <section className="learn-attachments"><h3><Download size={18}/> Tài liệu đính kèm</h3>{lesson.attachments.map((attachment, index) => <a key={`${attachment.url}-${index}`} href={attachmentDownloadUrl(attachment)} download={attachment.name || true}><span>{attachment.name || `Tài liệu ${index + 1}`}</span><Download size={15}/></a>)}</section>}
            {lesson.quiz && <section className="learn-quiz-card"><div><Trophy size={19}/><div><b>{lesson.quiz.title}</b><p>{lesson.quiz.description || 'Bài kiểm tra kiến thức sau bài học.'}</p><small>{lesson.quiz.timeLimit ? `${lesson.quiz.timeLimit} phút · ` : ''}Điểm đạt {lesson.quiz.passScore}% · Tối đa {lesson.quiz.maxAttempts} lần{lesson.quiz.myResult ? ` · Lượt gần nhất: ${lesson.quiz.myResult.score}%` : ''}</small></div></div><Link to={`/learn/${courseId}/quiz/${lesson.quiz._id}`} className="learn-quiz-start">{lesson.quiz.myResult?.passed ? 'Xem kết quả' : 'Làm bài kiểm tra'}</Link></section>}
          </article>
          <footer className="learn-lesson-nav"><button className="learn-prev-button" disabled={currentIndex <= 0} onClick={() => lessons[currentIndex - 1] && selectLesson(lessons[currentIndex - 1])}><ArrowLeft size={16}/> Bài trước</button><div>{!currentDone && <button className="learn-complete-button" disabled={busy} onClick={markComplete}>{busy ? 'Đang lưu…' : <><Check size={16}/> Đánh dấu hoàn thành</>}</button>}{nextLesson && <button className="learn-next-button" disabled={!currentDone} title={!currentDone ? 'Hoàn thành bài hiện tại để mở bài tiếp theo' : ''} onClick={() => selectLesson(nextLesson)}>Bài tiếp theo <ArrowRight size={16}/></button>}{!nextLesson && currentDone && <span className="learn-course-finished"><Trophy size={17}/> Bạn đã hoàn thành khóa học!</span>}</div></footer>
        </>}
      </main>
    </div>
    {showCompletion && <div className="learn-modal-backdrop" role="presentation"><section className="learn-completion-modal" role="dialog" aria-modal="true" aria-labelledby="learn-complete-title"><button className="learn-modal-close" onClick={() => setShowCompletion(false)} aria-label="Đóng"><X size={18}/></button><span className="learn-trophy"><Trophy size={29}/></span><h2 id="learn-complete-title">Chúc mừng bạn!</h2><p>Bạn đã hoàn thành tất cả bài học trong khóa <b>{outline.course.title}</b>.</p><Link to={`/courses/${courseId}`}><Check size={16}/> Hoàn tất</Link></section></div>}
  </div>;
}
