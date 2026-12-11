/**
 * Centralized API Client for S.N.R.S. GENXERAAI Portal
 * Connects all student, public, and admin operations to the same backend.
 */
(function (global) {
  const TOKEN_KEY = "snrs_genxeraai_token_v1";
  const USER_CACHE_KEY = "snrs_genxeraai_user_v1";

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    if (user) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_CACHE_KEY);
  }

  function getCachedUser() {
    try {
      const raw = localStorage.getItem(USER_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function request(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    const token = getToken();
    if (token) headers.Authorization = "Bearer " + token;

    const res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && token) {
        setSession(null, null);
      }
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  global.GenXAPI = {
    getToken,
    setSession,
    getCachedUser,
    isAdmin: (user) => Boolean(user && user.role === "ROLE_ADMIN"),
    isStudent: (user) => Boolean(user && (user.role === "ROLE_STUDENT" || user.role === "student")),
    clearSession: () => setSession(null, null),
    logout: async () => {
      try {
        await request("POST", "/api/auth/logout");
      } catch {
        // ignore network errors on logout
      }
      setSession(null, null);
    },

    // Auth
    registerStudent: async (payload) => {
      const data = await request("POST", "/api/auth/register", payload);
      setSession(data.token, data.user);
      return data;
    },
    login: async (payload) => {
      const data = await request("POST", "/api/auth/login", payload);
      setSession(data.token, data.user);
      return data;
    },
    adminLogin: async (payload) => {
      const data = await request("POST", "/api/auth/admin/login", payload);
      setSession(data.token, data.user);
      return data;
    },
    fetchMe: async () => {
      if (!getToken()) return null;
      try {
        const data = await request("GET", "/api/auth/me");
        setSession(getToken(), data.user);
        return data;
      } catch {
        setSession(null, null);
        return null;
      }
    },

    // Public pages & Single Source of Truth pricing
    getPublicSettings: () => request("GET", "/api/public/settings"),
    submitContact: (payload) => request("POST", "/api/public/contact", payload),
    getInternships: () => request("GET", "/api/internships"),
    getInternship: (id) => request("GET", `/api/internships/${encodeURIComponent(id)}`),
    getCourses: () => request("GET", "/api/courses"),
    getCourse: (id) => request("GET", `/api/courses/${encodeURIComponent(id)}`),

    // Student portal
    getStudentDashboard: () => request("GET", "/api/student/dashboard"),
    updateStudentProfile: (payload) => request("PUT", "/api/student/profile", payload),
    updateAccountSettings: (payload) => request("PUT", "/api/account/settings", payload),
    submitInternshipApplication: (payload) => request("POST", "/api/internship-applications", payload),
    submitCourseEnrollment: (payload) => request("POST", "/api/course-enrollments", payload),
    toggleCourseModule: (enrollmentId, moduleId) =>
      request("PATCH", `/api/course-enrollments/${encodeURIComponent(enrollmentId)}/modules/${encodeURIComponent(moduleId)}`),
    markNotificationRead: (notifId) =>
      request("PATCH", `/api/notifications/${encodeURIComponent(notifId)}/read`),
    markAllNotificationsRead: () => request("PATCH", "/api/notifications/read-all"),

    // Centralized Admin Portal
    getAdminOverview: () => request("GET", "/api/admin/overview"),
    getAdminStudentDetail: (userId) => request("GET", `/api/admin/students/${encodeURIComponent(userId)}`),
    updateAdminStudent: (userId, payload) =>
      request("PATCH", `/api/admin/students/${encodeURIComponent(userId)}`, payload),
    createAdminInternship: (payload) => request("POST", "/api/admin/internships", payload),
    updateAdminInternship: (id, payload) =>
      request("PATCH", `/api/admin/internships/${encodeURIComponent(id)}`, payload),
    deleteAdminInternship: (id) =>
      request("DELETE", `/api/admin/internships/${encodeURIComponent(id)}`),
    updateApplicationStatus: (appId, payload) =>
      request("PATCH", `/api/admin/internship-applications/${encodeURIComponent(appId)}/status`, payload),
    createAdminCourse: (payload) => request("POST", "/api/admin/courses", payload),
    updateAdminCourse: (id, payload) =>
      request("PATCH", `/api/admin/courses/${encodeURIComponent(id)}`, payload),
    createLearningResource: (payload) => request("POST", "/api/admin/learning-resources", payload),
    updateEnrollmentStatus: (enrId, payload) =>
      request("PATCH", `/api/admin/course-enrollments/${encodeURIComponent(enrId)}/status`, payload),
    issueCertificate: (enrollmentId, notes) =>
      request("POST", "/api/admin/certificates", { enrollmentId, notes }),
    updateCertificateStatus: (certId, status) =>
      request("PATCH", `/api/admin/certificates/${encodeURIComponent(certId)}`, { status }),
    sendAdminNotification: (payload) => request("POST", "/api/admin/notifications", payload),
    updateAdminPricing: (payload) => request("PUT", "/api/admin/pricing", payload),
    updateSystemSettings: (payload) => request("PUT", "/api/admin/settings", payload),
    resetDemoDatabase: () => request("POST", "/api/admin/reset-demo")
  };
})(window);
