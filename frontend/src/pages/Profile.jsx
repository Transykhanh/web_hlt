import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import AvatarUpload from "../components/AvatarUpload";
import "./Profile.css";

const emptyProfile = { bio: "", experience: "", expertise: [], socialLinks: { website: "", linkedin: "", github: "" } };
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
  const [instructorRequest, setInstructorRequest] = useState(null);
  const [requestForm, setRequestForm] = useState({ bio: "", expertise: "", experience: "", socialLinks: { website: "", linkedin: "", github: "" } });
  const [requestSaving, setRequestSaving] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate(`/login?redirect=${encodeURIComponent(profilePath)}`, { replace: true });
      return;
    }
    api.get("/api/users/me").then(async ({ data }) => {
      setUser(data.user);
      setInstructorProfile({ ...emptyProfile, ...(data.instructorProfile || {}), socialLinks: { ...emptyProfile.socialLinks, ...(data.instructorProfile?.socialLinks || {}) } });
      setExpertiseText((data.instructorProfile?.expertise || []).join(", "));
      try { const requestResponse = await api.get("/api/instructor-requests/me"); setInstructorRequest(requestResponse.data.data); }
      catch (error) { setProblem(errorMessage(error)); }
    }).catch((error) => {
      if (error.response?.status === 401) navigate(`/login?redirect=${encodeURIComponent(profilePath)}`, { replace: true });
      else setProblem(errorMessage(error));
    }).finally(() => setLoading(false));
  }, [navigate, profilePath]);

  const updateField = (field, value) => setUser((current) => ({ ...current, [field]: value }));
  const updateSocial = (field, value) => setInstructorProfile((current) => ({ ...current, socialLinks: { ...current.socialLinks, [field]: value } }));
  const submitInstructorRequest = async (event) => {
    event?.preventDefault(); setProblem(""); setNotice("");
    if (!requestForm.bio.trim()) { setProblem("Vui lòng nhập phần giới thiệu."); return; }
    setRequestSaving(true);
    try {
      const { data } = await api.post("/api/instructor-requests", { ...requestForm, expertise: requestForm.expertise.split(",").map((item) => item.trim()).filter(Boolean) });
      setInstructorRequest(data.data); setNotice("Đã gửi yêu cầu làm giảng viên.");
    } catch (error) { setProblem(errorMessage(error)); }
    finally { setRequestSaving(false); }
  };
  const cancelInstructorRequest = async () => {
    setRequestSaving(true); setProblem("");
    try { const { data } = await api.delete("/api/instructor-requests/me"); setInstructorRequest(data.data); setNotice("Đã hủy yêu cầu."); }
    catch (error) { setProblem(errorMessage(error)); }
    finally { setRequestSaving(false); }
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true); setNotice(""); setProblem("");
    const payload = { fullName: user.fullName, avatar: user.avatar };
    if (user.isInstructor) {
      payload.bio = instructorProfile.bio;
      payload.experience = instructorProfile.experience || "";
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
    <header className="profile-heading"><span>{user.isInstructor ? "KHÔNG GIAN GIẢNG VIÊN" : "TÀI KHOẢN"}</span><h1>{user.isInstructor ? "Hồ sơ giảng viên" : "Hồ sơ cá nhân"}</h1><p>{user.isInstructor ? "Cập nhật thông tin cá nhân và chuyên môn hiển thị cùng khóa học." : "Quản lý thông tin hiển thị trên CodeLearn."}</p>{user.isInstructor && <p className="profile-instructor-badge">✓ Giảng viên · <a href="/instructor/dashboard">Vào trang quản lý giảng viên</a></p>}</header>
    {notice && <p className="profile-message success" role="status">{notice}</p>}{problem && <p className="profile-message error" role="alert">{problem}</p>}
    <form className="profile-card" onSubmit={save}>
      <section className="profile-section"><h2>Thông tin cá nhân</h2>
        <label>Email<input type="email" value={user.email} readOnly /></label>
        <label>Họ và tên<input type="text" value={user.fullName} onChange={(event) => updateField("fullName", event.target.value)} required /></label>
        <AvatarUpload value={user.avatar || ""} onChange={(avatar) => updateField("avatar", avatar)} />
      </section>
      {!user.isInstructor && <section className="profile-section profile-instructor-request"><h2>Trở thành giảng viên</h2>
        {instructorRequest?.status === "pending" ? <><p>Yêu cầu của bạn đang chờ admin duyệt.</p><button type="button" className="profile-request-secondary" disabled={requestSaving} onClick={cancelInstructorRequest}>{requestSaving ? "Đang xử lý..." : "Hủy yêu cầu"}</button></> : instructorRequest?.status === "approved" ? <p>Yêu cầu đã được duyệt. Làm mới hồ sơ để cập nhật quyền giảng viên.</p> : <>
          {instructorRequest?.status === "rejected" && <p className="profile-request-rejection">Yêu cầu trước đó bị từ chối: {instructorRequest.reviewNote || "Không có lý do."}</p>}
          <div className="profile-request-form">
            <label>Giới thiệu<textarea rows="4" value={requestForm.bio} onChange={(event) => setRequestForm((current) => ({ ...current, bio: event.target.value }))}/></label>
            <label>Chuyên môn <span className="profile-hint">(phân cách bằng dấu phẩy)</span><input value={requestForm.expertise} onChange={(event) => setRequestForm((current) => ({ ...current, expertise: event.target.value }))} placeholder="React, JavaScript, CSS"/></label>
            <label>Kinh nghiệm<textarea rows="3" value={requestForm.experience} onChange={(event) => setRequestForm((current) => ({ ...current, experience: event.target.value }))} placeholder="Kinh nghiệm giảng dạy hoặc làm việc"/></label>
            <div className="profile-social-grid">{["website", "linkedin", "github"].map((field) => <label key={field}>{field}<input type="url" value={requestForm.socialLinks[field]} onChange={(event) => setRequestForm((current) => ({ ...current, socialLinks: { ...current.socialLinks, [field]: event.target.value } }))} placeholder="https://"/></label>)}</div>
            <button className="profile-request-primary" type="button" onClick={() => submitInstructorRequest()} disabled={requestSaving}>{requestSaving ? "Đang gửi..." : instructorRequest?.status === "rejected" ? "Gửi lại yêu cầu" : "Gửi yêu cầu"}</button>
          </div>
        </>}
      </section>}
      {user.isInstructor && <section className="profile-section"><h2>Hồ sơ giảng viên</h2>
        <label>Giới thiệu<textarea rows="5" value={instructorProfile.bio || ""} onChange={(event) => setInstructorProfile((current) => ({ ...current, bio: event.target.value }))} /></label>
        <label>Kinh nghiệm<textarea rows="3" value={instructorProfile.experience || ""} onChange={(event) => setInstructorProfile((current) => ({ ...current, experience: event.target.value }))} /></label>
        <label>Chuyên môn <span className="profile-hint">(phân cách bằng dấu phẩy)</span><input type="text" value={expertiseText} onChange={(event) => setExpertiseText(event.target.value)} placeholder="React, JavaScript, CSS" /></label>
        <div className="profile-social-grid">{["website", "linkedin", "github"].map((field) => <label key={field}>{field}<input type="url" value={instructorProfile.socialLinks?.[field] || ""} onChange={(event) => updateSocial(field, event.target.value)} placeholder="https://" /></label>)}</div>
      </section>}
      <div className="profile-actions"><button type="submit" disabled={saving}>{saving ? "Đang lưu..." : "Lưu thay đổi"}</button></div>
    </form>
  </div></Page>;
}
