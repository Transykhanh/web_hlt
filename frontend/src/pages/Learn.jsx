import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BookOpen } from "lucide-react";
import api from "../services/api";

export default function Learn() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [lesson, setLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadLearningContent() {
      if (!localStorage.getItem("token")) {
        navigate(`/login?redirect=${encodeURIComponent(`/learn/${courseId}`)}`, { replace: true });
        return;
      }

      try {
        const enrollmentResponse = await api.get("/api/enrollments/me", {
          params: { courseId },
        });
        const enrollment = enrollmentResponse.data?.data;
        if (!enrollment || !["active", "completed"].includes(enrollment.status)) {
          navigate(`/courses/${courseId}`, { replace: true });
          return;
        }

        const courseResponse = await api.get(`/api/courses/${courseId}`);
        if (!active) return;
        const courseData = courseResponse.data?.data;
        setCourse(courseData);
        setLesson(courseData?.chapters?.flatMap((chapter) => chapter.lessons || [])[0] || null);
      } catch (requestError) {
        if (!active) return;
        setError(requestError.response?.data?.message || "Không tải được nội dung khóa học.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadLearningContent();
    return () => { active = false; };
  }, [courseId, navigate]);

  if (loading) return <main className="learn-page"><p>Đang tải khóa học...</p></main>;
  if (error) return <main className="learn-page"><p role="alert">{error}</p><Link to={`/courses/${courseId}`}>Quay lại khóa học</Link></main>;
  if (!course) return null;

  return (
    <main className="learn-page" style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
      <Link to={`/courses/${courseId}`}>← Chi tiết khóa học</Link>
      <h1>{course.title}</h1>
      {lesson ? (
        <section aria-label="Nội dung bài học">
          <h2>{lesson.title}</h2>
          {lesson.videoUrl && (
            <video controls style={{ width: "100%", maxHeight: 600 }} src={lesson.videoUrl}>
              Trình duyệt không hỗ trợ phát video.
            </video>
          )}
          {lesson.content && <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7 }}>{lesson.content}</div>}
          {lesson.codeExample && <pre><code>{lesson.codeExample}</code></pre>}
        </section>
      ) : (
        <p><BookOpen size={18} aria-hidden="true" /> Khóa học chưa có bài học.</p>
      )}
    </main>
  );
}
