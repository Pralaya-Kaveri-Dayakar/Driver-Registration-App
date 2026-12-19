import apiClient from "./apiClient";

export const driverService = {
  // Personal profile
  async registerProfile(formData) {
    const res = await apiClient.post("/api/drivers/register", formData);
    return res.data;
  },

  async getProfile() {
    const res = await apiClient.get("/api/drivers/profile");
    return res.data;
  },

  async updateProfile(formData) {
    const res = await apiClient.put("/api/drivers/profile", formData);
    return res.data;
  },

  async getRegistrationStatus() {
    const res = await apiClient.get("/api/drivers/registration-status");
    return res.data;
  },

  // KYC
  async uploadKyc(formData) {
    const res = await apiClient.post("/api/kyc/upload", formData);
    return res.data;
  },

  async getKycStatus() {
    const res = await apiClient.get("/api/kyc/status");
    return res.data;
  },

  async updateKyc(formData) {
    const res = await apiClient.put("/api/kyc/update", formData);
    return res.data;
  },

  // Driving Licence
  async addLicense(formData) {
    const res = await apiClient.post("/api/license/add", formData);
    return res.data;
  },

  async getLicenseDetails() {
    const res = await apiClient.get("/api/license/details");
    return res.data;
  },

  async updateLicense(formData) {
    const res = await apiClient.put("/api/license/update", formData);
    return res.data;
  },

  // Vehicle
  async addVehicle(formData) {
    const res = await apiClient.post("/api/vehicles/add", formData);
    return res.data;
  },

  async getVehicleDetails() {
    const res = await apiClient.get("/api/vehicles/details");
    return res.data;
  },

  async updateVehicle(formData) {
    const res = await apiClient.put("/api/vehicles/update", formData);
    return res.data;
  },

  // Bank
  async addBank(formData) {
    const res = await apiClient.post("/api/bank/add", formData);
    return res.data;
  },

  async getBankDetails() {
    const res = await apiClient.get("/api/bank/details");
    return res.data;
  },

  async updateBank(formData) {
    const res = await apiClient.put("/api/bank/update", formData);
    return res.data;
  },

  // Work Preferences
  async addPreferences(payload) {
    const res = await apiClient.post("/api/preferences/add", payload);
    return res.data;
  },

  async getPreferences() {
    const res = await apiClient.get("/api/preferences");
    return res.data;
  },

  async updatePreferences(payload) {
    const res = await apiClient.put("/api/preferences/update", payload);
    return res.data;
  },

  // Authenticated Document Blob fetch
  async fetchDocumentBlob(documentUrl) {
    const res = await apiClient.get(documentUrl, { responseType: "blob" });
    return res.data;
  },
};
