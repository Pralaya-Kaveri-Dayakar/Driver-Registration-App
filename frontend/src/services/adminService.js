import apiClient from "./apiClient";

export const adminService = {
  async login(email, password) {
    const res = await apiClient.post("/api/admin/login", { email, password });
    return res.data;
  },

  async getDashboard() {
    const res = await apiClient.get("/api/admin/dashboard");
    return res.data;
  },

  async listDrivers(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== "" && v !== null && v !== undefined)
    );
    const res = await apiClient.get("/api/admin/drivers", { params: cleanParams });
    return res.data;
  },

  async getDriverDetails(driverId) {
    const res = await apiClient.get(`/api/admin/drivers/${driverId}`);
    return res.data;
  },

  async verifySection(section, driverId, payload) {
    const res = await apiClient.put(`/api/admin/${section}/${driverId}/verify`, payload);
    return res.data;
  },

  async approveDriver(driverId, notes) {
    const res = await apiClient.put(`/api/admin/drivers/${driverId}/approve`, {
      notes: notes || "All documents verified and registration approved.",
    });
    return res.data;
  },

  async rejectDriver(driverId, payload) {
    const res = await apiClient.put(`/api/admin/drivers/${driverId}/reject`, payload);
    return res.data;
  },
};
