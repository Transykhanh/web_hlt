import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import api from "../services/api";
import "./Login.css";

const CODE_LINES = [
    [["tk-cm", "// tiếp tục từ chỗ bạn đã dừng"]],
    [["tk-kw", "import"], ["", " { hocVien } "], ["tk-kw", "from"], ["tk-str", ' "./ban"'], ["", ";"]],
    [],
    [["tk-kw", "const"], ["", " baiTiepTheo = hocVien."], ["tk-fn", "tiepTuc"], ["", "({"]],
    [["", "  khoaHoc: "], ["tk-str", '"JavaScript cơ bản"'], ["", ","]],
    [["", "  bai: "], ["tk-str", "12"], ["", ","]],
    [["", "});"]],
    [],
    [["", "baiTiepTheo."], ["tk-fn", "batDau"], ["", "();"]],
];

function Brand({ className = "" }) {
    return (
        <div className={`login-brand ${className}`}>
            &lt;học_code<span className="slash">/</span>&gt;
        </div>
    );
}

function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [remember, setRemember] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        // Read the submitted form controls directly so browser autofill is included,
        // even when it did not trigger React's onChange handler.
        const formData = new FormData(e.currentTarget);
        const submittedEmail = String(formData.get("email") || "").trim().toLowerCase();
        const submittedPassword = String(formData.get("password") || "");

        try {
            const response = await api.post("/auth/login", {
                email: submittedEmail,
                password: submittedPassword,
            });

            const token = response.data.token;
            localStorage.setItem("token", token);
            window.dispatchEvent(new Event("authchange"));
            const tokenPayload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
            const redirect = new URLSearchParams(location.search).get("redirect");
            const destination = location.state?.from;
            const returnPath = redirect || (destination ? `${destination.pathname}${destination.search || ""}` : "/");
            navigate(tokenPayload.role === "admin" ? "/admin/dashboard" : returnPath, { replace: true });
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    "Email hoặc mật khẩu không chính xác."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page">
            <aside className="login-aside" aria-hidden="true">
                <Brand />

                <div className="aside-body">
                    <h2>
                        Học lập trình bằng cách <em>viết code</em>, mỗi ngày một chút.
                    </h2>

                    <div className="editor">
                        <div className="editor-tabs">
                            <span className="editor-tab active">tiep-tuc.js</span>
                            <span className="editor-tab">bai-tap.js</span>
                        </div>

                        <pre className="editor-code">
                            {CODE_LINES.map((tokens, i) => {
                                const isLast = i === CODE_LINES.length - 1;
                                return (
                                    <span key={i} className={`ln${isLast ? " current" : ""}`}>
                                        {tokens.map(([cls, text], j) => (
                                            <span key={j} className={cls || undefined}>
                                                {text}
                                            </span>
                                        ))}
                                        {isLast && <span className="caret" />}
                                        {tokens.length === 0 && " "}
                                    </span>
                                );
                            })}
                        </pre>

                        <div className="editor-status">
                            <span>
                                <span className="dot" />
                                sẵn sàng
                            </span>
                            <span>UTF-8 · JavaScript</span>
                        </div>
                    </div>
                </div>

                <p className="aside-note">
                    Bài học ngắn, có bài tập thực hành, đi theo lộ trình rõ ràng.
                </p>
            </aside>

            <main className="login-main">
                <form className="login-form" onSubmit={handleLogin}>
                    <Brand className="login-brand-mobile" />

                    <div className="login-header">
                        <p className="login-eyebrow">$ đăng nhập</p>
                        <h1>Chào mừng trở lại</h1>
                        <p>Đăng nhập để học tiếp từ bài bạn đang làm dở.</p>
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

                        <div className="password-wrapper">
                            <input
                                id="password"
                                name="password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="current-password"
                                placeholder="Nhập mật khẩu"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />

                            <button
                                type="button"
                                className="toggle-password"
                                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                                aria-pressed={showPassword}
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    <div className="login-options">
                        <label className="remember">
                            <input
                                type="checkbox"
                                checked={remember}
                                onChange={(e) => setRemember(e.target.checked)}
                            />
                            Ghi nhớ đăng nhập
                        </label>

                        <Link to="/forgot-password">Quên mật khẩu?</Link>
                    </div>

                    {error && (
                        <p className="login-error" role="alert">
                            {error}
                        </p>
                    )}

                    <button type="submit" className="login-button" disabled={loading}>
                        {loading ? (
                            <>
                                <LoaderCircle size={18} className="spin" aria-hidden="true" />
                                Đang đăng nhập...
                            </>
                        ) : (
                            <>
                                Đăng nhập
                                <ArrowRight size={18} aria-hidden="true" />
                            </>
                        )}
                    </button>

                    <div className="login-footer">
                        Chưa có tài khoản? <Link to="/register">Tạo tài khoản</Link>
                    </div>
                </form>
            </main>
        </div>
    );
}

export default Login;