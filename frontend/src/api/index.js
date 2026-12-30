import api from "./client";

export const authApi = {
  google: (credential) => api.post("/auth/google/", { credential }),
  githubAuthorizeUrl: (next = "") => api.get("/auth/github/", { params: next ? { next } : {} }),
  me: () => api.get("/auth/me/"),
  updateProfile: (formData) => api.patch("/auth/me/", formData, { headers: { "Content-Type": "multipart/form-data" } }),
  becomeCreator: () => api.post("/auth/become-creator/"),
  logout: (refresh) => api.post("/auth/logout/", { refresh }),
};

export const configApi = {
  get: () => api.get("/config/"),
};

export const sessionsApi = {
  list: (params) => api.get("/sessions/", { params }),
  get: (id) => api.get(`/sessions/${id}/`),
  categories: () => api.get("/categories/"),
  create: (data) => api.post("/sessions/", data, formDataConfig(data)),
  update: (id, data) => api.patch(`/sessions/${id}/`, data, formDataConfig(data)),
  remove: (id) => api.delete(`/sessions/${id}/`),
};

export const bookingsApi = {
  list: (scope = "active") => api.get("/bookings/", { params: { scope } }),
  create: (sessionId) => api.post("/bookings/", { session: sessionId }),
  get: (id) => api.get(`/bookings/${id}/`),
  cancel: (id) => api.post(`/bookings/${id}/cancel/`),
  confirmPayment: (id) => api.post(`/bookings/${id}/confirm-payment/`),
  verifyRazorpayPayment: (id, payload) => api.post(`/bookings/${id}/verify-payment/`, payload),
  abandon: (id) => api.post(`/bookings/${id}/abandon/`),
};

export const creatorApi = {
  overview: () => api.get("/creator/overview/"),
  sessionBookings: (id) => api.get(`/creator/sessions/${id}/bookings/`),
};

function formDataConfig(data) {
  if (data instanceof FormData) return { headers: { "Content-Type": "multipart/form-data" } };
  return {};
}
