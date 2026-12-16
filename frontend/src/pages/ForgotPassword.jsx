import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, KeyRound, Mail, ShieldCheck } from "lucide-react";
import api from "../services/api";
import "./ForgotPassword.css";

const steps = ["Email", "Xác minh", "Mật khẩu mới"];

export default function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;
    const timer = window.setTimeout(() => setResendCountdown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCountdown]);

  const handleRequestOtp = async () => {
    setLoading(true); setError(""); setNotice("");
    try {
      const { data } = await api.post("/api/password-reset/forgot-password", { email: email.trim().toLowerCase() });
      setNotice(data.message || "Nếu email tồn tại, mã xác minh đã được gửi.");
      setStep(2);
      setOtp("");
      setResendCountdown(data.resendAfterSeconds || 60);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Không thể gửi mã xác minh. Vui lòng thử lại.");
    } finally { setLoading(false); }
  };

  const handleRequestOtpSubmit = (event) => {
    event.preventDefault();
    void handleRequestOtp();
  };

  const handleVerifyOtp = async (event) => {
    event.preventDefault();
    setLoading(true); setError(""); setNotice("");
    try {
      const { data } = await api.post("/api/password-reset/verify-otp", { email: email.trim().toLowerCase(), otp: otp.trim() });
      setResetToken(data.resetToken);
      setStep(3);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Mã xác minh không đúng hoặc đã hết hạn.");
    } finally { setLoading(false); }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    setError(""); setNotice("");
    if (newPassword !== confirmPassword) {
      setError("Mật khẩu xác nhận chưa khớp.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/api/password-reset/reset-password", { resetToken, newPassword });
      setNotice(data.message || "Đặt lại mật khẩu thành công.");
      setComplete(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Không thể đặt lại mật khẩu. Vui lòng thử lại.");
    } finally { setLoading(false); }
  };

  return <main className="forgot-page">
    <div className="forgot-orb forgot-orb-one"/><div className="forgot-orb forgot-orb-two"/>
    <Link className="forgot-brand" to="/"><span>&lt;/&gt;</span> Code<span>Learn</span></Link>
    <section className="forgot-card" aria-labelledby="forgot-title">
      <div className="forgot-icon">{complete ? <ShieldCheck size={24}/> : step === 1 ? <Mail size={23}/> : <KeyRound size={23}/>}</div>
      {!complete && <div className="forgot-steps" aria-label={`Bước ${step} trên 3`}>{steps.map((label, index) => <div className={step >= index + 1 ? "active" : ""} key={label}><span>{index + 1}</span><small>{label}</small></div>)}</div>}
      <header className="forgot-heading"><h1 id="forgot-title">{complete ? "Mật khẩu đã được đổi" : step === 1 ? "Quên mật khẩu?" : step === 2 ? "Kiểm tra email" : "Tạo mật khẩu mới"}</h1><p>{complete ? "Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ." : step === 1 ? "Nhập email tài khoản để nhận mã xác minh đặt lại mật khẩu." : step === 2 ? <>Mã 6 chữ số đã được gửi đến <b>{email}</b>.</> : "Chọn mật khẩu mới có ít nhất 6 ký tự."}</p></header>

      {error && <div className="forgot-message error" role="alert">{error}</div>}
      {notice && <div className="forgot-message notice" role="status">{notice}</div>}

      {!complete && step === 1 && <form className="forgot-form" onSubmit={handleRequestOtpSubmit}>
        <label htmlFor="forgot-email">Email</label><input id="forgot-email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="ten@email.com" value={email} onChange={(event) => setEmail(event.target.value)} required/>
        <button type="submit" disabled={loading}>{loading ? "Đang gửi mã..." : <>Gửi mã xác minh <ArrowRight size={17}/></>}</button>
      </form>}

      {!complete && step === 2 && <form className="forgot-form" onSubmit={handleVerifyOtp}>
        <label htmlFor="forgot-otp">Mã xác minh</label><input id="forgot-otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="Nhập mã 6 chữ số" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} required/>
        <button type="submit" disabled={loading || otp.length !== 6}>{loading ? "Đang xác minh..." : <>Xác minh mã <ArrowRight size={17}/></>}</button>
        <div className="forgot-form-links"><button type="button" onClick={() => { setStep(1); setOtp(""); setError(""); setNotice(""); }}><ArrowLeft size={14}/> Đổi email</button><button type="button" onClick={() => void handleRequestOtp()} disabled={loading || resendCountdown > 0}>{loading ? "Đang gửi..." : resendCountdown > 0 ? `Gửi lại mã sau ${resendCountdown}s` : "Gửi lại mã"}</button></div>
      </form>}

      {!complete && step === 3 && <form className="forgot-form" onSubmit={handleResetPassword}>
        <label htmlFor="new-password">Mật khẩu mới</label><input id="new-password" type="password" autoComplete="new-password" minLength={6} placeholder="Ít nhất 6 ký tự" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required/>
        <label htmlFor="confirm-password">Xác nhận mật khẩu</label><input id="confirm-password" type="password" autoComplete="new-password" minLength={6} placeholder="Nhập lại mật khẩu mới" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required/>
        <button type="submit" disabled={loading}>{loading ? "Đang lưu..." : <>Đặt lại mật khẩu <ArrowRight size={17}/></>}</button>
      </form>}

      {complete ? <Link className="forgot-primary-link" to="/login">Đăng nhập</Link> : <Link className="forgot-back-link" to="/login"><ArrowLeft size={15}/> Quay lại đăng nhập</Link>}
    </section>
    <p className="forgot-footnote">Bảo vệ tài khoản của bạn cùng CodeLearn</p>
  </main>;
}
