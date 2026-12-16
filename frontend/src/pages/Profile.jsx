import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import AvatarUpload from "../components/AvatarUpload";
import "./Profile.css";

const emptyProfile = { bio: "", expertise: [], socialLinks: { website: "", linkedin: "", github: "" } };
const errorMessage = (error) => error.response?.data?.message || "Đã xảy ra lỗi. Vui lòng thử lại.";

export default function Profile({ embedded = false }) {
  const navigate = useNavigate();
  const profilePath = embedded ? "/instructor/profile" : "/profile";
  const [user, setUser] = useState(null);
  const [instructorProfile, setInstructorProfile] = useState(emptyProfile);
  const [expertiseText, setExpertiseText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate(`/login?redirect=${encodeURIComponent(profilePath)}`, { replace: true });
      return;
    }
    api.get("/api/users/me").then(({ data }) => {
      setUser(data.user);
      setInstructorProfile({ ...emptyProfile, ...(data.instructorProfile || {}), socialLinks: { ...emptyProfile.socialLinks, ...(data.instructorProfile?.socialLinks || {}) } });
      setExpertiseText((data.instructorProfile?.expertise || []).join(", "));
    }).catch((error) => {
      if (error.response?.status === 401) navigate(`/login?redirect=${encodeURIComponent(profilePath)}`, { replace: true });
      else setProblem(errorMessage(error));
    }).finally(() => setLoading(false));
  }, [navigate, profilePath]);

  const updateField = (field, value) => setUser((current) => ({ ...current, [field]: value }));
  const updateSocial = (field, value) => setInstructorProfile((current) => ({ ...current, socialLinks: { ...current.socialLinks, [field]: value } }));

  const save = async (event) => {
    event.preventDefault();
    setSaving(true); setNotice(""); setProblem("");
    const payload = { fullName: user.fullName, avatar: user.avatar };
    if (user.isInstructor) {
      payload.bio = instructorProfile.bio;
      payload.expertise = expertiseText.split(",").map((item) => item.trim()).filter(Boolean);
      payload.socialLinks = instructorProfile.socialLinks;
    }
    try {
      const { data } = await api.put("/api/users/me", payload);
      setUser(data.user);
      setInstructorProfile({ ...emptyProfile, ...(data.instructorProfile || {}), socialLinks: { ...emptyProfile.socialLinks, ...(data.instructorProfile?.socialLinks || {}) } });
      setExpertiseText((data.instructorProfile?.expertise || []).join(", "));
      setNotice("Đã cập nhật hồ sơ cá nhân.");
      window.dispatchEvent(new Event("profilechange"));
    } catch (error) { setProblem(errorMessage(error)); }
    finally { setSaving(false); }
  };

  const Page = embedded ? "div" : "main";
  if (loading) return <Page className={`profile-page${embedded ? " profile-page-embedded" : ""}`}><p className="profile-loading">Đang tải hồ sơ...</p></Page>;
  if (!user) return <Page className={`profile-page${embedded ? " profile-page-embedded" : ""}`}><div className="profile-card"><h1>Hồ sơ cá nhân</h1>{problem && <p className="profile-message error">{problem}</p>}</div></Page>;

  return <Page className={`profile-page${embedded ? " profile-page-embedded" : ""}`}><div className="profile-shell">
    <header className="profile-heading"><span>{user.isInstructor ? "KHÔNG GIAN GIẢNG VIÊN" : "TÀI KHOẢN"}</span><h1>{user.isInstructor ? "Hồ sơ giảng viên" : "Hồ sơ cá nhân"}</h1><p>{user.isInstructor ? "Cập nhật thông tin cá nhân và chuyên môn hiển thị cùng khóa học." : "Quản lý thông tin hiển thị trên CodeLearn."}</p></header>
    {notice && <p className="profile-message success" role="status">{notice}</p>}{problem && <p className="profile-message error" role="alert">{problem}</p>}
    <form className="profile-card" onSubmit={save}>
      <section className="profile-section"><h2>Thông tin cá nhân</h2>
        <label>Email<input type="email" value={user.email} readOnly /></label>
        <label>Họ và tên<input type="text" value={user.fullName} onChange={(event) => updateField("fullName", event.target.value)} required /></label>
        <AvatarUpload value={user.avatar || ""} onChange={(avatar) => updateField("avatar", avatar)} />
      </section>
      {user.isInstructor && <section className="profile-section"><h2>Hồ sơ giảng viên</h2>
        <label>Giới thiệu<textarea rows="5" value={instructorProfile.bio || ""} onChange={(event) => setInstructorProfile((current) => ({ ...current, bio: event.target.value }))} /></label>
        <label>Chuyên môn <span className="profile-hint">(phân cách bằng dấu phẩy)</span><input type="text" value={expertiseText} onChange={(event) => setExpertiseText(event.target.value)} placeholder="React, JavaScript, CSS" /></label>
        <div className="profile-social-grid">{["website", "linkedin", "github"].map((field) => <label key={field}>{field}<input type="url" value={instructorProfile.socialLinks?.[field] || ""} onChange={(event) => updateSocial(field, event.target.value)} placeholder="https://" /></label>)}</div>
      </section>}
      <div className="profile-actions"><button type="submit" disabled={saving}>{saving ? "Đang lưu..." : "Lưu thay đổi"}</button></div>
    </form>
  </div></Page>;
}
