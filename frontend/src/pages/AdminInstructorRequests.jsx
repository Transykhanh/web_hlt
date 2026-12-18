import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, UserRound, X } from "lucide-react";
import api from "../services/api";
import "./AdminInstructorRequests.css";

const tabs = [{ id: "pending", label: "Chờ duyệt" }, { id: "approved", label: "Đã duyệt" }, { id: "rejected", label: "Bị từ chối" }, { id: "all", label: "Tất cả" }];
const errorText = (error) => error.response?.data?.message || "Không thể hoàn tất thao tác.";
const formatDate = (value) => value ? new Date(value).toLocaleString("vi-VN", { dateStyle: "medium", timeStyle: "short" }) : "—";

export default function AdminInstructorRequests() {
  const [status, setStatus] = useState("pending"); const [requests, setRequests] = useState([]); const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(""); const [rejecting, setRejecting] = useState(null); const [reviewNote, setReviewNote] = useState(""); const [error, setError] = useState("");
  const load = useCallback(async () => { setLoading(true); setError(""); try { const { data } = await api.get(`/api/admin/instructor-requests?status=${status}`); setRequests(data.data || []); } catch (e) { setError(errorText(e)); } finally { setLoading(false); } }, [status]);
  useEffect(() => { load(); }, [load]);
  const act = async (request, action, note = "") => { setBusy(request._id); setError(""); try { await api.post(`/api/admin/instructor-requests/${request._id}/${action}`, action === "reject" ? { reviewNote: note } : {}); setRejecting(null); setReviewNote(""); await load(); } catch (e) { setError(errorText(e)); } finally { setBusy(""); } };

  return <div className="admin-instructor-requests"><header className="air-heading"><div><span>QUẢN LÝ TÀI KHOẢN</span><h1>Yêu cầu làm giảng viên</h1><p>Xem xét hồ sơ và phản hồi yêu cầu tham gia giảng dạy.</p></div></header>
    {error && <p className="air-error" role="alert">{error}</p>}
    <nav className="air-tabs" aria-label="Lọc yêu cầu">{tabs.map((tab) => <button key={tab.id} className={status === tab.id ? "active" : ""} onClick={() => setStatus(tab.id)}>{tab.label}</button>)}</nav>
    {loading ? <p className="air-empty">Đang tải yêu cầu...</p> : requests.length === 0 ? <p className="air-empty">Không có yêu cầu trong trạng thái này.</p> : <div className="air-list">{requests.map((request) => { const user = request.userId || {}; return <article className="air-card" key={request._id}>
      <header><div className="air-identity"><span className="air-avatar">{user.avatar ? <img src={user.avatar} alt="" onError={(e) => { e.currentTarget.remove(); }}/> : <UserRound size={22}/>}</span><div><h2>{user.fullName || "Tài khoản đã xóa"}</h2><a href={`mailto:${user.email}`}>{user.email || ""}</a></div></div><time>{formatDate(request.createdAt)}</time></header>
      <div className="air-detail"><b>Giới thiệu</b><p>{request.bio || "—"}</p><b>Chuyên môn</b><p>{request.expertise?.length ? request.expertise.join(", ") : "—"}</p><b>Kinh nghiệm</b><p>{request.experience || "—"}</p><b>Liên kết</b><p className="air-links">{["website", "linkedin", "github"].filter((key) => request.socialLinks?.[key]).map((key) => <a key={key} href={request.socialLinks[key]} target="_blank" rel="noreferrer">{key}<ExternalLink size={13}/></a>)}{!Object.values(request.socialLinks || {}).some(Boolean) && "—"}</p>
        {request.reviewNote && <><b>Ghi chú duyệt</b><p>{request.reviewNote}</p></>}
      </div>
      {request.status === "pending" && <footer><button disabled={!!busy} onClick={() => act(request, "approve")}><Check size={16}/>{busy === request._id ? "Đang xử lý..." : "Duyệt"}</button><button className="air-reject" disabled={!!busy} onClick={() => { setRejecting(request); setReviewNote(""); }}><X size={16}/>Từ chối</button></footer>}
      {request.status !== "pending" && <span className={`air-status ${request.status}`}>{({ approved: "Đã duyệt", rejected: "Bị từ chối", cancelled: "Đã hủy" })[request.status]}</span>}
    </article>; })}</div>}
    {rejecting && <div className="air-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setRejecting(null); }}><section className="air-dialog" role="dialog" aria-modal="true" aria-labelledby="air-dialog-title"><button className="air-close" onClick={() => setRejecting(null)} aria-label="Đóng"><X size={18}/></button><h2 id="air-dialog-title">Từ chối yêu cầu</h2><p>Nhập lý do để người gửi biết cần cải thiện điều gì.</p><form onSubmit={(e) => { e.preventDefault(); act(rejecting, "reject", reviewNote); }}><label>Lý do từ chối<textarea required minLength="2" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} rows="4"/></label><footer><button type="button" className="air-cancel" onClick={() => setRejecting(null)}>Hủy</button><button type="submit" className="air-reject" disabled={!!busy || !reviewNote.trim()}>{busy ? "Đang xử lý..." : "Xác nhận từ chối"}</button></footer></form></section></div>}
  </div>;
}
