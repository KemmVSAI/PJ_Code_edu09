/**
 * AuthContext — trạng thái đăng nhập toàn app (user + token).
 *
 * - Token persist localStorage "litreview.token" (đồng bộ key với api.ts).
 * - Khi app load: fetchMe() khôi phục phiên từ token; token chết → xoá token,
 *   user = null. Trong lúc chờ `loading=true` để guard không đá về login sớm.
 * - login()/register() từ api.ts; logout() thu hồi token server-side + xoá local.
 * - Đổi auth ở tab khác → storage event đồng bộ (logout nơi khác → đây cũng out).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { saveTour } from "@/lib/onboarding";
import { fetchMe, loginUser, logoutUser, registerUser, type AuthUser } from "@/lib/api";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, displayName: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = "litreview.token";

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setToken(value: string | null) {
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* localStorage bị chặn — phiên không persist, vẫn chạy in-memory */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // Khôi phục phiên khi app load: có token → fetchMe; lỗi → xoá token.
  useEffect(() => {
    let cancelled = false;
    const token = readToken();
    if (!token) {
      setLoading(false);
      return;
    }
    fetchMe()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch(() => {
        if (!cancelled) setToken(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Tab khác logout → tab này cũng out (storage event chỉ bắn cho tab KHÁC).
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === TOKEN_KEY && event.newValue === null) {
        setUser(null);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await loginUser(email, password);
    setToken(res.token);
    setUser(res.user);
  }, []);

  const register = useCallback(async (email: string, displayName: string, password: string) => {
    const res = await registerUser(email, displayName, password);
    saveTour(res.user.user_id, 0);
    setToken(res.token);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    saveTour("", null);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth phải dùng trong <AuthProvider>");
  return ctx;
}
