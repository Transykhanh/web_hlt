import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, Clock3, ExternalLink, FileText, GraduationCap, Search, X, XCircle, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import './AdminPendingCourses.css';

const levelNames = { beginner: 'Cơ bản', intermediate: 'Trung cấp', advanced: 'Nâng cao' };
const dateTime = (value) => value ? new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const countLessons = (chapters = []) => chapters.reduce((sum, chapter) => sum + (chapter.lessons?.length || 0), 0);
const countQuestions = (course) => (course.quizzes || []).reduce((sum, quiz) => sum + (quiz.questions?.length || 0), 0);
const videoEmbed = (url = '') => {
  const youtube = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}`;
  const vimeo = url.match(/vimeo\.com\/(\d+)/);
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : '';
};

function Checklist({ course }) {
  const lessons = countLessons(course.chapters);
  const checks = [
    ['Có ảnh bìa', Boolean(course.thumbnail)],
    ['Có mô tả', Boolean(course.description?.trim())],
    ['Có ít nhất một chương', (course.chapters?.length || 0) > 0],
    ['Có bài học', lessons > 0],
    ['Có kết quả học tập', (course.learningOutcomes || []).some(Boolean)],
    ['Có yêu cầu đầu vào', (course.requirements || []).some(Boolean)],
  ];
  return <div className="review-checklist">{checks.map(([label, complete]) => <span className={complete ? 'complete' : 'missing'} key={label}>{complete ? <CheckCircle2 size={15}/> : <XCircle size={15}/>} {label}</span>)}</div>;
}

function QuizDetails({ quiz }) {
  return <section className="review-quiz">
    <header><div><b>{quiz.title}</b><p>{quiz.description || 'Không có mô tả bài kiểm tra.'}</p></div><span>{quiz.questions?.length || 0} câu hỏi</span></header>
    <div className="review-quiz-meta"><span>Điểm đạt: <b>{quiz.passScore}%</b></span><span>Thời gian: <b>{quiz.timeLimit ? `${quiz.timeLimit} phút` : 'Không giới hạn'}</b></span><span>Số lượt: <b>{quiz.maxAttempts || 3}</b></span></div>
    {quiz.questions?.length ? <ol className="review-question-list">{quiz.questions.map((question, index) => <li key={question._id}>
      <div className="review-question-heading"><b>{index + 1}. {question.content}</b><span>{question.type} · {question.points || 1} điểm</span></div>
      {question.options?.length > 0 && <ul>{question.options.map((option) => <li className={String(question.correctAnswer) === option.key || (Array.isArray(question.correctAnswer) && question.correctAnswer.includes(option.key)) ? 'correct-answer' : ''} key={option.key}><b>{option.key}.</b> {option.text}{(String(question.correctAnswer) === option.key || (Array.isArray(question.correctAnswer) && question.correctAnswer.includes(option.key))) && <strong> · Đáp án đúng</strong>}</li>)}</ul>}
      {question.explanation && <p className="review-explanation">Giải thích: {question.explanation}</p>}
    </li>)}</ol> : <p className="review-no-questions">Bài kiểm tra chưa có câu hỏi.</p>}
  </section>;
}

function CourseReview({ course, note, setNote, busy, error, review, close }) {
  const lessons = countLessons(course.chapters);
  const allQuizzes = course.quizzes || [];
  const lessonQuizIds = new Set((course.chapters || []).flatMap((chapter) => (chapter.lessons || []).map((lesson) => lesson.quiz?._id).filter(Boolean)));
  const courseQuizzes = allQuizzes.filter((quiz) => !lessonQuizIds.has(quiz._id));
  return <div className="review-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
    <section className="review-dialog" role="dialog" aria-modal="true" aria-labelledby="review-title">
      <header className="review-dialog-header"><div><small>KHÓA HỌC CHỜ DUYỆT</small><h2 id="review-title">{course.title}</h2></div><button type="button" onClick={close} aria-label="Đóng"><X size={20}/></button></header>
      <div className="review-dialog-body">
        <section className="review-overview">
          <div className="review-course-meta">
            <span><b>Giảng viên</b>{course.instructorId?.fullName || 'Giảng viên'} · {course.instructorId?.email || '—'}</span>
            <span><b>Danh mục</b>{course.categoryId?.name || 'Chưa phân loại'}</span>
            <span><b>Trình độ</b>{levelNames[course.level] || course.level || '—'}</span>
            <span><b>Thời lượng</b>{course.duration || 'Chưa cập nhật'}</span>
            <span><b>Học phí</b>{course.price ? `${Number(course.price).toLocaleString('vi-VN')} ₫` : 'Miễn phí'}</span>
            <span><b>Slug</b><code>{course.slug || '—'}</code></span>
            <span><b>Gửi duyệt</b>{dateTime(course.submittedAt)}</span>
            <span><b>Tạo / cập nhật</b>{dateTime(course.createdAt)} / {dateTime(course.updatedAt)}</span>
            <span><b>Trạng thái trước gửi</b>{course.submittedFromStatus === 'rejected' ? 'Đã bị từ chối, gửi lại' : course.submittedFromStatus === 'draft' ? 'Bản nháp mới' : 'Không có dữ liệu'}</span>
          </div>
          <div className="review-counts"><span><b>{course.chapters?.length || 0}</b> chương</span><span><b>{lessons}</b> bài học</span><span><b>{countQuestions(course)}</b> câu hỏi</span></div>
          <h3>Checklist nội dung</h3><Checklist course={course}/>
        </section>

        <section className="review-course-description"><h3>Mô tả khóa học</h3><p>{course.description || 'Chưa có mô tả.'}</p>
          {(course.learningOutcomes || []).length > 0 && <div><b>Kết quả học được</b><ul>{course.learningOutcomes.map((item, index) => item && <li key={index}>{item}</li>)}</ul></div>}
          {(course.requirements || []).length > 0 && <div><b>Yêu cầu đầu vào</b><ul>{course.requirements.map((item, index) => item && <li key={index}>{item}</li>)}</ul></div>}
        </section>
        <section className="review-instructor"><h3><GraduationCap size={17}/> Hồ sơ giảng viên</h3><div>{course.instructorId?.avatar ? <img src={course.instructorId.avatar} alt=""/> : <span className="review-avatar-placeholder">{course.instructorId?.fullName?.slice(0, 1) || 'G'}</span>}<div><b>{course.instructorId?.fullName || 'Giảng viên'}</b><small>{course.instructorProfile?.bio || 'Chưa có phần giới thiệu.'}</small>{course.instructorProfile?.expertise?.length > 0 && <div className="review-expertise">{course.instructorProfile.expertise.map((item) => <span key={item}>{item}</span>)}</div>}</div></div></section>

        <section className="review-curriculum"><header><div><h3>Nội dung khóa học</h3><p>{course.chapters?.length || 0} chương · {lessons} bài học</p></div></header>
          {course.chapters?.map((chapter, chapterIndex) => <article className="review-chapter" key={chapter._id}>
            <h4>Chương {chapter.order ?? chapterIndex + 1}: {chapter.title}</h4>
            {chapter.lessons?.map((lesson, lessonIndex) => <details className="review-lesson" key={lesson._id}>
              <summary><span>Bài {lesson.order ?? lessonIndex + 1}: {lesson.title}</span><small>{lesson.duration || 0} phút{lesson.isPreview ? ' · Học thử' : ''}{lesson.isHidden ? ' · Đang ẩn' : ''}</small></summary>
              <div className="review-lesson-body">
                <div className="review-flags"><span>{lesson.isPreview ? 'Được học thử' : 'Không học thử'}</span><span>{lesson.isHidden ? 'Đang ẩn' : 'Đang hiển thị'}</span><span>Thứ tự: {lesson.order ?? lessonIndex + 1}</span></div>
                {lesson.videoUrl && <div className="review-video"><div className="review-resource-heading">Video bài học</div>{videoEmbed(lesson.videoUrl) ? <iframe src={videoEmbed(lesson.videoUrl)} title={`Video: ${lesson.title}`} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen/> : <a href={lesson.videoUrl} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Mở video trong tab mới</a>}<small>Đường dẫn: {lesson.videoUrl}</small></div>}
                {lesson.content && <div className="review-text-block"><b>Nội dung bài học</b><pre>{lesson.content}</pre></div>}
                {lesson.codeExample && <div className="review-text-block"><b>Ví dụ mã nguồn</b><pre><code>{lesson.codeExample}</code></pre></div>}
                {lesson.attachments?.length > 0 && <div className="review-attachments"><b><FileText size={15}/> Tài liệu đính kèm</b>{lesson.attachments.map((attachment, index) => <a key={`${attachment.url}-${index}`} href={attachment.url} target="_blank" rel="noreferrer"><span>{attachment.name || `Tài liệu ${index + 1}`}</span><ExternalLink size={14}/></a>)}</div>}
                {lesson.quiz && <QuizDetails quiz={lesson.quiz}/>}
              </div>
            </details>)}
          </article>)}
          {courseQuizzes.map((quiz) => <QuizDetails key={quiz._id} quiz={quiz}/>)}
        </section>

        {(course.reviewHistory?.length > 0 || course.reviewNote) && <section className="review-history"><h3>Lịch sử duyệt</h3>{course.reviewHistory?.map((item, index) => <article key={`${item.reviewedAt}-${index}`}><b>{item.action === 'approved' ? 'Đã duyệt' : item.action === 'returned' ? 'Gửi lại chỉnh sửa' : 'Từ chối'}</b><time>{dateTime(item.reviewedAt)}</time>{item.note && <p>{item.note}</p>}</article>)}{course.reviewNote && !course.reviewHistory?.length && <p>{course.reviewNote}</p>}</section>}

        {error && <div className="review-error" role="alert">{error}</div>}
        <section className="review-actions-panel"><label>Ghi chú duyệt (không bắt buộc khi duyệt; bắt buộc khi từ chối hoặc gửi chỉnh sửa)<textarea rows="3" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Nhập nhận xét hoặc nội dung cần giảng viên chỉnh sửa"/></label>
          <div><button className="review-return" disabled={busy || !note.trim()} onClick={() => review('return')}><ArrowLeft size={15}/> Gửi giảng viên chỉnh sửa</button><button className="review-reject" disabled={busy || !note.trim()} onClick={() => review('reject')}><X size={15}/> Từ chối</button><button className="review-approve" disabled={busy} onClick={() => review('approve')}><Check size={15}/> {busy ? 'Đang xử lý…' : 'Duyệt và xuất bản'}</button></div>
        </section>
      </div>
    </section>
  </div>;
}

function PendingChangeItem({ item, type, onReview }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const review = async (action) => {
    setBusy(true);
    try {
      const ok = await onReview(type, item._id, action, note);
      if (ok) setNote('');
    } finally { setBusy(false); }
  };
  return <article className="admin-change-item">
    <div className="admin-change-item-title"><span className="admin-change-new">{item.pendingDeletion ? 'XÓA' : 'MỚI'}</span><div><b>{item.pendingDeletion ? (type === 'chapter' ? `Yêu cầu xóa chương: ${item.title}` : `Yêu cầu xóa bài học: ${item.title}`) : type === 'chapter' ? `Chương mới: ${item.title}` : `Bài học mới: ${item.title}`}</b><small>{type === 'lesson' ? `Chương ${item.chapterTitle || '—'} · ${item.duration || 0} phút` : `${item.lessons?.length || 0} bài học`}</small></div></div>
    {item.videoUrl && <a href={item.videoUrl} target="_blank" rel="noreferrer"><ExternalLink size={13}/> Mở video</a>}
    {item.attachments?.length > 0 && <span className="admin-change-attachments">{item.attachments.length} tài liệu đính kèm</span>}
    {item.quiz && <details className="admin-change-quiz"><summary>{item.quiz.title} · {item.quiz.questions?.length || 0} câu hỏi</summary>{item.quiz.questions?.map((question, index) => <p key={question._id}>{index + 1}. {question.content}</p>)}</details>}
    {item.approvalNote && <p className="admin-change-old-note">Ghi chú trước: {item.approvalNote}</p>}
    <div className="admin-change-review"><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Lý do từ chối (bắt buộc khi từ chối)"/><button className="approve" disabled={busy} onClick={() => review('approve')}><Check size={14}/> Duyệt</button><button className="reject" disabled={busy || !note.trim()} onClick={() => review('reject')}><X size={14}/> Từ chối</button></div>
  </article>;
}

function PendingChanges({ groups, updates, withdrawals, loading, error, onReview, onReviewRequest }) {
  if (loading) return <div className="admin-review-empty">Đang tải các yêu cầu chờ duyệt…</div>;
  if (error) return <div className="admin-review-error" role="alert">{error}</div>;
  const hasItems = groups.length || updates.length || withdrawals.length;
  if (!hasItems) return <div className="admin-review-empty"><CheckCircle2 size={28}/><b>Không có thay đổi chờ duyệt</b><span>Nội dung mới, cập nhật khóa học và yêu cầu rút khóa sẽ xuất hiện tại đây.</span></div>;
  return <div className="admin-change-groups">
    {withdrawals.map((course) => <PendingRequestCard key={`withdraw-${course._id}`} kind="withdrawal" item={course} onReview={onReviewRequest}/>)}
    {updates.map((course) => <PendingRequestCard key={`update-${course._id}`} kind="course-update" item={course} onReview={onReviewRequest}/>)}
    {groups.map(({ course, newChapters, newLessons }) => <article className="admin-change-course" key={course._id}>
      <header><div><span className="admin-change-published">ĐÃ XUẤT BẢN</span><h3>{course.title}</h3><p>Giảng viên: {course.instructorId?.fullName || 'Giảng viên'} · {course.instructorId?.email || ''}</p></div><span className="admin-change-count">{newChapters.length + newLessons.length} yêu cầu</span></header>
      <div className="admin-change-items">{newChapters.map((chapter) => <PendingChangeItem key={`chapter-${chapter._id}`} item={chapter} type="chapter" onReview={onReview}/>)}{newLessons.map((lesson) => <PendingChangeItem key={`lesson-${lesson._id}`} item={lesson} type="lesson" onReview={onReview}/>)}</div>
    </article>)}
  </div>;
}

function PendingRequestCard({ kind, item, onReview }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const isWithdrawal = kind === 'withdrawal';
  const changes = item.pendingCourseChanges || {};
  const review = async (action) => { setBusy(true); try { await onReview(kind, item._id, action, note); } finally { setBusy(false); } };
  return <article className="admin-change-course">
    <header><div><span className="admin-change-published">{isWithdrawal ? 'YÊU CẦU RÚT KHÓA' : 'CẬP NHẬT THÔNG TIN KHÓA HỌC'}</span><h3>{item.title}</h3><p>Giảng viên: {item.instructorId?.fullName || 'Giảng viên'} · {item.instructorId?.email || ''}</p></div></header>
    {!isWithdrawal && <dl className="admin-course-change-fields">{Object.entries(changes).filter(([key]) => key !== 'slug').map(([key, value]) => <div key={key}><dt>{({ title: 'Tiêu đề', description: 'Mô tả', thumbnail: 'Ảnh bìa', categoryId: 'Danh mục', price: 'Giá', level: 'Trình độ', learningOutcomes: 'Kết quả học tập', requirements: 'Yêu cầu đầu vào' })[key] || key}</dt><dd>{Array.isArray(value) ? value.join(', ') : key === 'categoryId' ? String(value) : String(value ?? '')}</dd></div>)}</dl>}
    {isWithdrawal && <p>Giảng viên gửi yêu cầu ngày {item.withdrawalRequestedAt ? new Date(item.withdrawalRequestedAt).toLocaleString('vi-VN') : ''}. {item.withdrawalRequestNote}</p>}
    <div className="admin-change-review"><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ghi chú (bắt buộc nếu từ chối)"/><button className="approve" disabled={busy} onClick={() => review('approve')}><Check size={14}/> {isWithdrawal ? 'Duyệt rút khóa' : 'Duyệt cập nhật'}</button><button className="reject" disabled={busy || !note.trim()} onClick={() => review('reject')}><X size={14}/> Từ chối</button></div>
  </article>;
}
export default function AdminPendingCourses() {
  const [courses, setCourses] = useState([]);
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('courses');
  const [changeGroups, setChangeGroups] = useState([]);
  const [courseUpdates, setCourseUpdates] = useState([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState([]);
  const [changeLoading, setChangeLoading] = useState(false);
  const [changeError, setChangeError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/api/admin/courses/pending', { params: { page, limit: 10, keyword: keyword.trim() } });
      setCourses(data.data || []);
      setPagination(data.pagination || { page, limit: 10, total: data.data?.length || 0, totalPages: 1 });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể tải danh sách khóa học.');
    } finally { setLoading(false); }
  }, [keyword, page]);

  useEffect(() => {
    const timer = window.setTimeout(load, 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  const loadChanges = useCallback(async () => {
    setChangeLoading(true);
    setChangeError('');
    try {
      const { data } = await api.get('/api/admin/changes/pending');
      setChangeGroups(data.data?.groups || []);
      setCourseUpdates(data.data?.courseUpdates || []);
      setWithdrawalRequests(data.data?.withdrawalRequests || []);
    } catch (requestError) {
      setChangeError(requestError.response?.data?.message || 'Không tải được danh sách thay đổi.');
    } finally { setChangeLoading(false); }
  }, []);

  useEffect(() => { if (tab === 'changes') loadChanges(); }, [tab, loadChanges]);

  const review = async (action) => {
    if (action !== 'approve' && !note.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/api/admin/courses/${selected._id}/${action}`, { reviewNote: note.trim() });
      setNotice(action === 'approve' ? 'Đã duyệt và xuất bản khóa học.' : action === 'return' ? 'Đã gửi khóa học về cho giảng viên chỉnh sửa.' : 'Đã từ chối khóa học.');
      setSelected(null);
      setNote('');
      if (page > 1 && courses.length === 1) setPage((value) => value - 1);
      else await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Không thể xử lý khóa học.');
    } finally { setBusy(false); }
  };

  const reviewRequest = async (kind, id, action, reviewNote) => {
    const endpoint = kind === 'withdrawal' ? 'withdrawals' : 'course-updates';
    try {
      await api.post(`/api/admin/${endpoint}/${id}/${action}`, { reviewNote });
      setNotice(action === 'approve' ? 'Đã duyệt yêu cầu.' : 'Đã từ chối yêu cầu.');
      await loadChanges();
      return true;
    } catch (requestError) {
      setChangeError(requestError.response?.data?.message || 'Không thể xử lý yêu cầu.');
      return false;
    }
  };
  const pageNumbers = useMemo(() => Array.from({ length: pagination.totalPages }, (_item, index) => index + 1), [pagination.totalPages]);
  const reviewChange = async (type, id, action, reviewNote) => {
    try {
      await api.post(`/api/admin/changes/${type}/${id}/${action}`, { reviewNote });
      setNotice(action === 'approve' ? 'Đã duyệt nội dung mới.' : 'Đã từ chối và gửi ghi chú cho giảng viên.');
      await loadChanges();
    } catch (requestError) {
      setChangeError(requestError.response?.data?.message || 'Không thể cập nhật nội dung.');
      return false;
    }
  };

  return <main className="admin-review-page"><div className="admin-review-shell">
    <header className="admin-review-header"><div><p>KIỂM DUYỆT NỘI DUNG</p><span>Xem nội dung và phản hồi trước khi xuất bản.</span></div><Link to="/admin/courses"><ArrowLeft size={16}/> Quản lý khóa học</Link></header>
    {notice && <div className="admin-review-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Đóng"><X size={16}/></button></div>}
    {error && !selected && <div className="admin-review-error" role="alert">{error}<button onClick={load}>Thử lại</button></div>}
    <section className="admin-review-list">
      <nav className="admin-review-tabs" aria-label="Loại nội dung chờ duyệt"><button className={tab === 'courses' ? 'active' : ''} onClick={() => setTab('courses')}><GraduationCap size={15}/> Khóa học chờ duyệt</button><button className={tab === 'changes' ? 'active' : ''} onClick={() => setTab('changes')}><Layers size={15}/> Thay đổi chờ duyệt{changeGroups.reduce((sum, group) => sum + group.newChapters.length + group.newLessons.length, 0) + courseUpdates.length + withdrawalRequests.length > 0 && <small>{changeGroups.reduce((sum, group) => sum + group.newChapters.length + group.newLessons.length, 0) + courseUpdates.length + withdrawalRequests.length}</small>}</button></nav>
      {tab === 'courses' ? <>
      <div className="admin-review-list-head"><div><h2>Hàng đợi xét duyệt</h2><span>{pagination.total} khóa học chờ duyệt</span></div><label className="admin-review-search"><Search size={17}/><input value={keyword} onChange={(event) => { setKeyword(event.target.value); setPage(1); }} placeholder="Tìm tên hoặc slug khóa học"/><kbd>⌕</kbd></label></div>
      {loading ? <div className="admin-review-empty">Đang tải danh sách…</div> : courses.length ? <div className="admin-review-cards">{courses.map((course) => <article className="admin-review-card" key={course._id}>
        <div className="admin-review-card-image">{course.thumbnail ? <img src={course.thumbnail} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }}/> : <BookOpenFallback/>}</div>
        <div className="admin-review-card-content"><div className="admin-review-card-meta"><span>Chờ duyệt</span><small><Clock3 size={13}/> {dateTime(course.submittedAt)}</small></div><h3>{course.title}</h3><p>{course.instructorId?.fullName || 'Giảng viên'} · {course.categoryId?.name || 'Chưa phân loại'}</p><div className="admin-review-card-stats"><span>{course.chapters?.length || 0} chương</span><span>{countLessons(course.chapters)} bài</span><span>{countQuestions(course)} câu quiz</span></div><button onClick={() => { setSelected(course); setNote(''); setError(''); }}>Xem hồ sơ và duyệt</button></div>
      </article>)}</div> : <div className="admin-review-empty"><CheckCircle2 size={30}/><b>{keyword ? 'Không tìm thấy khóa học phù hợp' : 'Không có khóa học chờ duyệt'}</b><span>{keyword ? 'Thử một từ khóa khác.' : 'Khóa học mới gửi sẽ xuất hiện tại đây.'}</span></div>}
      {pagination.totalPages > 1 && <nav className="admin-review-pagination" aria-label="Phân trang">{pageNumbers.map((number) => <button className={page === number ? 'active' : ''} key={number} onClick={() => setPage(number)}>{number}</button>)}</nav>}
      </> : <PendingChanges groups={changeGroups} updates={courseUpdates} withdrawals={withdrawalRequests} loading={changeLoading} error={changeError} onReview={reviewChange} onReviewRequest={reviewRequest}/>}
    </section>
    {selected && <CourseReview course={selected} note={note} setNote={setNote} busy={busy} error={error} review={review} close={() => { if (!busy) setSelected(null); }}/>}
  </div></main>;
}

function BookOpenFallback() {
  return <span className="admin-review-image-fallback"><GraduationCap size={28}/></span>;
}
