import axios from "axios";

/**
 * Axios client for the Django REST API.
 * - Attaches the JWT access token to every request
 * - Transparently refreshes it once on 401 (single-flight) and retries
 * - Emits "ahoum:logout" when the refresh token is no longer valid
 */
export const API_BASE = (import.meta.env.VITE_API_BASE || "/api").replace(/\/$/, "");
const TOKEN_KEY = "ahoum.tokens";

export const tokenStore = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(TOKEN_KEY)) || null;
    } catch {
      return null;
    }
  },
  set(tokens) {
    localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
  },
};

export const api = axios.create({ baseURL: API_BASE, timeout: 20000 });

api.interceptors.request.use((config) => {
  const tokens = tokenStore.get();
  if (tokens?.access) config.headers.Authorization = `Bearer ${tokens.access}`;
  return config;
});

let refreshPromise = null;

async function refreshAccessToken() {
  const tokens = tokenStore.get();
  if (!tokens?.refresh) throw new Error("No refresh token");
  // Plain axios: the refresh call itself must not be intercepted again
  const { data } = await axios.post(`${API_BASE}/auth/refresh/`, { refresh: tokens.refresh });
  tokenStore.set({ access: data.access, refresh: data.refresh || tokens.refresh });
  return data.access;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { response, config } = error;
    const isAuthCall = config?.url?.includes("/auth/");
    if (response?.status === 401 && config && !config._retried && !isAuthCall && tokenStore.get()?.refresh) {
      config._retried = true;
      try {
        refreshPromise = refreshPromise || refreshAccessToken();
        const access = await refreshPromise;
        refreshPromise = null;
        config.headers.Authorization = `Bearer ${access}`;
        return api(config);
      } catch (refreshError) {
        refreshPromise = null;
        tokenStore.clear();
        window.dispatchEvent(new CustomEvent("ahoum:logout"));
      }
    }
    return Promise.reject(error);
  }
);

/** Turn any axios error into a friendly message (and keep field errors). */
export function parseError(error) {
  const data = error?.response?.data;
  if (data && typeof data === "object") {
    const fieldErrors = data.errors && Object.keys(data.errors).length ? data.errors : data;
    if (fieldErrors && typeof fieldErrors === "object" && !Array.isArray(fieldErrors)) {
      const nonField = fieldErrors.non_field_errors;
      if (nonField) return { message: [].concat(nonField).join(" "), fields: {} };
    }
    return { message: data.detail || "Something went wrong.", fields: data.errors || {} };
  }
  if (error?.code === "ECONNABORTED") return { message: "The server took too long to respond.", fields: {} };
  if (!error?.response) return { message: "Network error. Is the server running?", fields: {} };
  return { message: `Request failed (${error.response.status}).`, fields: {} };
}

export default api;
