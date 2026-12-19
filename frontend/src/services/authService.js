import apiClient from "./apiClient";

export const authService = {
  async getOtpConfig() {
    const res = await apiClient.get("/api/auth/otp-config");
    return res.data;
  },

  async sendOtp(mobileNumber) {
    const res = await apiClient.post("/api/auth/send-otp", {
      mobile_number: mobileNumber,
    });
    return res.data;
  },

  async verifyOtp(mobileNumber, otp) {
    const res = await apiClient.post("/api/auth/verify-otp", {
      mobile_number: mobileNumber,
      otp,
    });
    return res.data;
  },

  async verifyFirebaseToken(idToken) {
    const res = await apiClient.post("/api/auth/firebase-verify", {
      id_token: idToken,
    });
    return res.data;
  },

  async logout(refreshToken) {
    const res = await apiClient.post("/api/auth/logout", {
      refresh_token: refreshToken || null,
    });
    return res.data;
  },
};
