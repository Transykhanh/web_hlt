import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../services/api";
import "./Login.css";

function Register() {
    const navigate = useNavigate();
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleRegister = async (e) => {
        e.preventDefault();
        setError("");

        if (!fullName.trim() || !email.trim() || !password || !confirmPassword) {
            setError("Vui lòng nhập đầy đủ thông tin.");
            return;
        }

        if (password !== confirmPassword) {
            setError("Mật khẩu xác nhận không khớp.");
            return;
        }

        if (password.length < 6) {
            setError("Mật khẩu phải ít nhất 6 ký tự.");
            return;
        }

        setLoading(true);
        try {
            await api.post("/auth/register", {
                fullName: fullName.trim(),
                email: email.trim().toLowerCase(),
                password,
            });
            navigate("/login", { state: { registered: true } });
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    "Đăng ký không thành công. Vui lòng thử lại."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page">
            <aside className="login-aside">
                <div className="login-brand">
                    &lt;học_code<span>/</span>&gt;
                </div>
                <div className="aside-body">
                    <h2>Tạo tài khoản và bắt đầu học ngay.</h2>
                    <pre className="code-card">
                        <code>
                            <span className="line cm">// đăng ký tài khoản mới</span>
                            <span className="line">
                                <span className="kw">const</span> taiKhoan ={" "}
                                <span className="str">"mới"</span>;
                            </span>
                            <span className="line">console.log(taiKhoan);</span>
                        </code>
                    </pre>
                </div>
                <p className="aside-note">
                    Đăng ký một lần, theo dõi tiến độ học tập của bạn.
                </p>
            </aside>

            <main className="login-main">
                <form className="login-form" onSubmit={handleRegister}>
                    <div className="login-brand login-brand-mobile">
                        &lt;học_code<span>/</span>&gt;
                    </div>

                    <div className="login-header">
                        <h1>Đăng ký</h1>
                        <p>Tạo tài khoản mới để truy cập khóa học.</p>
                    </div>

                    <div className="form-group">
                        <label htmlFor="fullName">Họ tên</label>
                        <input
                            id="fullName"
                            name="fullName"
                            type="text"
                            autoComplete="name"
                            autoCapitalize="words"
                            placeholder="Nguyễn Văn An"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="email">Email</label>
                        <input
                            id="email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            placeholder="ten@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="password">Mật khẩu</label>
                        <input
                            id="password"
                            name="password"
                            type="password"
                            autoComplete="new-password"
                            placeholder="Tối thiểu 6 ký tự"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="confirmPassword">Xác nhận mật khẩu</label>
                        <input
                            id="confirmPassword"
                            name="confirmPassword"
                            type="password"
                            autoComplete="new-password"
                            placeholder="Nhập lại mật khẩu"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                        />
                    </div>

                    {error && <p className="login-error">{error}</p>}

                    <button
                        type="submit"
                        className="login-button"
                        disabled={loading}
                    >
                        {loading ? "Đang đăng ký..." : "Đăng ký"}
                    </button>

                    <div className="login-footer">
                        Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
                    </div>
                </form>
            </main>
        </div>
    );
}

export default Register;