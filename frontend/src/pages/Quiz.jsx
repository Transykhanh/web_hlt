import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clock3, Flag, XCircle } from 'lucide-react';
import api from '../services/api';
import './Quiz.css';

const formatTime = (seconds) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
const answerText = (question, value) => {
  const values = Array.isArray(value) ? value : value == null ? [] : [value];
  return values.map((key) => question.options?.find((option) => option.key === String(key))?.text || String(key)).join(', ') || 'Chưa trả lời';
};
const sameSelection = (a, b) => Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((value) => b.includes(value)) : a === b;

export default function Quiz() {
  const { courseId, quizId } = useParams();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [marked, setMarked] = useState({});
  const [current, setCurrent] = useState(0);
  const [remaining, setRemaining] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const submittedRef = useRef(false);
  const lessonUrl = quiz?.lessonId ? `/learn/${courseId}/lesson/${quiz.lessonId}` : `/learn/${courseId}`;

  const loadQuiz = useCallback(async () => {
    setLoading(true);
    setError('');
    setResult(null);
    setAnswers({});
    setMarked({});
    setCurrent(0);
    setRemaining(null);
    submittedRef.current = false;
    try {
      const { data } = await api.get(`/api/quizzes/${quizId}`);
      const loaded = data.data;
      setQuiz(loaded);
      const latest = loaded.myAttempts?.[0];
      if (latest && (latest.passed || loaded.myAttempts.length >= (loaded.maxAttempts || 3))) {
        setResult({ ...latest, answers: [], attemptsUsed: loaded.myAttempts.length, maxAttempts: loaded.maxAttempts || 3, summaryOnly: true });
      }
      if (!latest || (!latest.passed && loaded.myAttempts.length < (loaded.maxAttempts || 3))) {
        setRemaining(loaded.timeLimit > 0 ? Math.round(loaded.timeLimit * 60) : null);
      }
    } catch (requestError) {
      const status = requestError.response?.status;
      if (status === 401) navigate(`/login?redirect=${encodeURIComponent(`/learn/${courseId}/quiz/${quizId}`)}`, { replace: true });
      else if (status === 403) navigate(`/learn/${courseId}`, { replace: true });
      else setError(requestError.response?.data?.message || 'Không tải được bài kiểm tra.');
    } finally { setLoading(false); }
  }, [courseId, navigate, quizId]);

  useEffect(() => { loadQuiz(); }, [loadQuiz]);
  const questions = quiz?.questions || [];
  const answeredCount = questions.filter((question) => answers[question._id] !== undefined).length;

  const submitQuiz = useCallback(async (timedOut = false) => {
    if (submittedRef.current || submitting || !quiz) return;
    submittedRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      const payload = questions.map((question) => ({ questionId: question._id, selected: answers[question._id] }));
      const { data } = await api.post('/api/quiz-results', { quizId, answers: payload });
      setResult({ ...data.data, timedOut });
    } catch (requestError) {
      submittedRef.current = false;
      setError(requestError.response?.data?.message || 'Không thể nộp bài kiểm tra.');
    } finally { setSubmitting(false); }
  }, [answers, questions, quiz, quizId, submitting]);

  const submitRef = useRef(submitQuiz);
  submitRef.current = submitQuiz;
  useEffect(() => {
    if (!quiz || result || remaining === null) return undefined;
    if (remaining <= 0) { submitRef.current(true); return undefined; }
    const timer = window.setTimeout(() => setRemaining((value) => value === null ? null : value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [quiz, remaining, result]);

  const leave = () => {
    if (!result && !window.confirm('Thoát bài kiểm tra? Tiến độ làm bài sẽ không được lưu.')) return;
    navigate(lessonUrl);
  };
  const choose = (question, key) => setAnswers((previous) => {
    if (question.type !== 'multiple') return { ...previous, [question._id]: key };
    const selected = previous[question._id] || [];
    return { ...previous, [question._id]: selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key] };
  });
  const retry = () => {
    setResult(null);
    setAnswers({});
    setMarked({});
    setCurrent(0);
    setRemaining(quiz?.timeLimit > 0 ? Math.round(quiz.timeLimit * 60) : null);
    submittedRef.current = false;
  };

  if (loading) return <main className="quiz-state"><span className="quiz-spinner"/>Đang tải bài kiểm tra…</main>;
  if (error && !quiz) return <main className="quiz-state"><p role="alert">{error}</p><button className="quiz-button" onClick={loadQuiz}>Thử lại</button><Link to={lessonUrl}>Về bài học</Link></main>;
  if (!quiz) return null;
  if (!questions.length && !result) return <main className="quiz-state"><p>{error || 'Bài kiểm tra chưa có câu hỏi.'}</p><Link to={lessonUrl}>Về bài học</Link></main>;

  if (result) {
    const passed = Boolean(result.passed);
    const canRetry = !passed && (result.attemptsUsed ?? result.attempt) < (result.maxAttempts || quiz.maxAttempts || 3);
    return <div className="quiz-result-page">
      <header className="quiz-result-top"><button onClick={() => navigate(lessonUrl)}><ArrowLeft size={17}/> Về bài học</button><span>{quiz.title}</span></header>
      <main className="quiz-result-content">
        <section className={`quiz-result-summary${passed ? ' passed' : ' failed'}`}>
          {passed ? <CheckCircle2 size={42}/> : <XCircle size={42}/>}
          <h1>{passed ? 'ĐẠT' : 'CHƯA ĐẠT'}</h1>
          <strong>Điểm: {result.score}/100</strong>
          <p>{passed ? 'Bạn đã đạt bài kiểm tra này.' : 'Hãy xem lại phần giải thích và thử lại khi sẵn sàng.'}</p>
          {result.timedOut && <small>Hết giờ, bài làm đã được tự động nộp.</small>}
          {result.summaryOnly && <small>{passed ? 'Bạn đã hoàn thành bài kiểm tra.' : 'Bạn đã hết lượt làm bài.'}</small>}
        </section>
        {result.answers?.length > 0 && <section className="quiz-review-list" aria-label="Đáp án và giải thích">
          {result.answers.map((answer, index) => {
            const question = questions.find((item) => item._id === String(answer.questionId)) || questions[index];
            if (!question) return null;
            return <article className="quiz-review-item" key={answer.questionId}>
              <div><b>Câu {index + 1}</b><span className={answer.isCorrect ? 'review-correct' : 'review-wrong'}>{answer.isCorrect ? '✓ Đúng' : '× Sai'}</span></div>
              <p>{question.content}</p>
              <small>Bạn chọn: {answerText(question, answer.selected)} · Đáp án: {answerText(question, answer.correctAnswer)}</small>
              {answer.explanation && <p className="quiz-explanation">Giải thích: {answer.explanation}</p>}
            </article>;
          })}
        </section>}
        <footer className="quiz-result-actions">{canRetry && <button className="quiz-submit" onClick={retry}>Làm lại (còn {(result.maxAttempts || quiz.maxAttempts || 3) - (result.attemptsUsed ?? result.attempt)} lượt)</button>}<button className="quiz-button" onClick={() => navigate(lessonUrl)}>Về bài học</button></footer>
      </main>
    </div>;
  }

  const question = questions[current];
  const selected = answers[question?._id];
  const isMultiple = question?.type === 'multiple';
  return <div className="quiz-page">
    <header className="quiz-header">
      <button className="quiz-exit" onClick={leave}><ArrowLeft size={17}/><span>Thoát</span></button>
      <b className="quiz-title">{quiz.title}</b>
      <div className={`quiz-clock${remaining !== null && remaining < 60 ? ' urgent' : ''}`}><Clock3 size={17}/>{remaining === null ? 'Không giới hạn' : formatTime(remaining)}</div>
      <span className="quiz-count">Câu {current + 1}/{questions.length}</span>
    </header>
    <div className="quiz-progress"><span style={{ width: `${questions.length ? answeredCount / questions.length * 100 : 0}%` }}/></div>
    <main className="quiz-main">
      <div className="quiz-answered-progress"><span>Tiến độ: {answeredCount}/{questions.length} câu đã trả lời</span><div><i style={{ width: `${questions.length ? answeredCount / questions.length * 100 : 0}%` }}/></div></div>
      {error && <div className="quiz-error" role="alert">{error}</div>}
      <section className="quiz-question-card">
        <header><b>Câu {current + 1}</b><span>{question.points || 1} điểm</span></header>
        <h1>{question.content}</h1>
        <div className={`quiz-options${question.type === 'true_false' ? ' true-false' : ''}`}>
          {(question.options || []).map((option) => {
            const active = isMultiple ? (selected || []).includes(option.key) : selected === option.key;
            return <button type="button" key={option.key} className={`quiz-option${active ? ' selected' : ''}`} aria-pressed={active} onClick={() => choose(question, option.key)}>
              <span className={isMultiple ? 'quiz-checkbox' : 'quiz-radio'}>{active && <Check size={14}/>}</span><b>{option.key}.</b><span>{option.text}</span>
            </button>;
          })}
        </div>
      </section>
      <nav className="quiz-navigation" aria-label="Điều hướng câu hỏi">
        <button className="quiz-button" disabled={current === 0} onClick={() => setCurrent((value) => value - 1)}><ArrowLeft size={16}/> Câu trước</button>
        <button className={`quiz-mark${marked[question._id] ? ' active' : ''}`} onClick={() => setMarked((value) => ({ ...value, [question._id]: !value[question._id] }))}><Flag size={15}/>{marked[question._id] ? 'Bỏ đánh dấu' : 'Đánh dấu xem lại'}</button>
        {current < questions.length - 1 && <button className="quiz-button" onClick={() => setCurrent((value) => value + 1)}>Câu tiếp <ArrowRight size={16}/></button>}
      </nav>
      <footer className="quiz-question-map"><div><span>Bảng câu hỏi:</span>{questions.map((item, index) => <button key={item._id} className={`${answers[item._id] !== undefined ? 'answered' : ''}${index === current ? ' current' : ''}${marked[item._id] ? ' marked' : ''}`} onClick={() => setCurrent(index)} aria-label={`Câu ${index + 1}${answers[item._id] !== undefined ? ', đã trả lời' : ', chưa trả lời'}`}>{index + 1}{answers[item._id] !== undefined && <Check size={12}/>}</button>)}</div>
        <button className="quiz-submit" disabled={submitting} onClick={() => {
          const unanswered = questions.length - answeredCount;
          if (unanswered && !window.confirm(`Còn ${unanswered} câu chưa trả lời. Vẫn nộp bài?`)) return;
          submitQuiz(false);
        }}>{submitting ? 'Đang nộp…' : 'Nộp bài'}</button>
      </footer>
    </main>
  </div>;
}
