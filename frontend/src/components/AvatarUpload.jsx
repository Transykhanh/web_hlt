import { useRef, useState } from "react";
import { ImagePlus, LoaderCircle, UploadCloud } from "lucide-react";
import api from "../services/api";
import "./AvatarUpload.css";

export default function AvatarUpload({ value = "", onChange, label = "Ảnh đại diện" }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const upload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn tệp ảnh.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Ảnh cần có dung lượng tối đa 5 MB.");
      event.target.value = "";
      return;
    }

    const body = new FormData();
    body.append("image", file);
    setUploading(true);
    try {
      const { data } = await api.post("/api/upload/avatar", body, { headers: { "Content-Type": "multipart/form-data" } });
      onChange(data.url);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Không thể tải ảnh lên. Vui lòng thử lại.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  return <div className="avatar-upload-field">
    <span className="avatar-upload-label">{label}</span>
    <div className="avatar-upload-control">
      <span className="avatar-upload-preview">{value ? <img src={value} alt="Xem trước ảnh đại diện" onError={(event) => { event.currentTarget.style.display = "none"; }}/> : <ImagePlus size={22}/>}</span>
      <div className="avatar-upload-copy"><b>{value ? "Ảnh đại diện đã chọn" : "Chưa có ảnh đại diện"}</b><small>Chọn ảnh từ máy tính · tối đa 5 MB</small><button type="button" onClick={() => inputRef.current?.click()} disabled={uploading}>{uploading ? <LoaderCircle size={15} className="avatar-upload-spin"/> : <UploadCloud size={15}/>} {uploading ? "Đang tải ảnh lên..." : value ? "Đổi ảnh" : "Chọn ảnh"}</button></div>
      <input ref={inputRef} className="avatar-upload-input" type="file" accept="image/*" onChange={upload} disabled={uploading}/>
    </div>
    {error && <p className="avatar-upload-error" role="alert">{error}</p>}
  </div>;
}
