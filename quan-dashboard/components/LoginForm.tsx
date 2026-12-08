"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!code.trim() || !password) {
      setError("Vui lòng nhập đầy đủ mã quán và mật khẩu.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim(), password }),
      });
      const data = await res.json();
      if (data.result === "success") {
        router.push("/dashboard");
        router.refresh();
      } else {
        setError(data.message || "Đăng nhập thất bại.");
      }
    } catch {
      setError("Không kết nối được, vui lòng kiểm tra mạng và thử lại.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="login-form" noValidate>
      <label htmlFor="code" className="login-label">
        Mã quán
      </label>
      <input
        id="code"
        type="text"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="Ví dụ: SG34DY"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className="login-input"
        aria-invalid={!!error && !code.trim()}
      />

      <label htmlFor="password" className="login-label">
        Mật khẩu
      </label>
      <div className="login-pass">
        <input
          id="password"
          type={showPassword ? "text" : "password"}
          autoComplete="off"
          placeholder="Nhập mật khẩu quán"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="login-input"
          aria-invalid={!!error && !password}
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          aria-pressed={showPassword}
          className="login-eye"
        >
          {showPassword ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M3 3L21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path
                d="M10.6 5.1C11.06 5.03 11.53 5 12 5C16.5 5 20 9 21 12C20.62 13.15 19.9 14.42 18.9 15.56M14.1 14.2C13.57 14.7 12.82 15 12 15C10.34 15 9 13.66 9 12C9 11.18 9.3 10.43 9.8 9.9M6.6 6.6C4.7 7.9 3.5 9.9 3 12C4 15 7.5 19 12 19C13.9 19 15.6 18.3 17 17.3"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M3 12C4 9 7.5 5 12 5C16.5 5 20 9 21 12C20 15 16.5 19 12 19C7.5 19 4 15 3 12Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
            </svg>
          )}
        </button>
      </div>

      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" disabled={loading} className="login-submit">
        {loading && <span className="spinner" aria-hidden="true" />}
        {loading ? "Đang đăng nhập…" : "Đăng nhập"}
      </button>
    </form>
  );
}
