import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, Filter, ArrowRight, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { adminService } from "../../services/adminService";
import { extractApiError } from "../../utils/formatters";
import StatusBadge from "../../components/StatusBadge";
import LoadingSpinner from "../../components/LoadingSpinner";
import AlertBanner from "../../components/AlertBanner";

export default function AdminDriversPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [registrationStatus, setRegistrationStatus] = useState(
    searchParams.get("registration_status") || ""
  );
  const [accountStatus, setAccountStatus] = useState(searchParams.get("account_status") || "");
  const [city, setCity] = useState(searchParams.get("city") || "");
  const [kycStatus, setKycStatus] = useState(searchParams.get("kyc_status") || "");
  const [licenseStatus, setLicenseStatus] = useState(searchParams.get("license_status") || "");
  const [vehicleStatus, setVehicleStatus] = useState(searchParams.get("vehicle_status") || "");
  const [bankStatus, setBankStatus] = useState(searchParams.get("bank_status") || "");
  const [page, setPage] = useState(Number(searchParams.get("page") || 1));

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total_pages: 1, total: 0 });

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminService.listDrivers({
        search: search.trim(),
        registration_status: registrationStatus,
        account_status: accountStatus,
        city: city.trim(),
        kyc_status: kycStatus,
        license_status: licenseStatus,
        vehicle_status: vehicleStatus,
        bank_status: bankStatus,
        page,
        limit: 12,
      });
      setItems(res.data?.items || []);
      setPagination(res.data?.pagination || { page: 1, total_pages: 1, total: 0 });
    } catch (err) {
      setError(extractApiError(err, "Failed to load drivers list."));
    } finally {
      setLoading(false);
    }
  }, [
    search,
    registrationStatus,
    accountStatus,
    city,
    kycStatus,
    licenseStatus,
    vehicleStatus,
    bankStatus,
    page,
  ]);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  const handleReset = () => {
    setSearch("");
    setRegistrationStatus("");
    setAccountStatus("");
    setCity("");
    setKycStatus("");
    setLicenseStatus("");
    setVehicleStatus("");
    setBankStatus("");
    setPage(1);
    setSearchParams({});
  };

  return (
    <div className="space-y-6">
      <div className="card-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Search &amp; Filter Drivers</h2>
          </div>
          <button type="button" onClick={handleReset} className="btn-secondary px-3 py-1.5 text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search name, mobile, email, ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="input-field pl-9"
            />
          </div>

          <input
            type="text"
            placeholder="Filter by city..."
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            className="input-field"
          />

          <select
            value={registrationStatus}
            onChange={(e) => {
              setRegistrationStatus(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="">All Registration Statuses</option>
            <option value="draft">Draft</option>
            <option value="in_progress">In Progress</option>
            <option value="pending_verification">Pending Verification</option>
            <option value="under_review">Under Review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>

          <select
            value={accountStatus}
            onChange={(e) => {
              setAccountStatus(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="">All Account Statuses</option>
            <option value="not_activated">Not Activated</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <select
            value={kycStatus}
            onChange={(e) => {
              setKycStatus(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="">KYC: All</option>
            <option value="pending">KYC: Pending</option>
            <option value="verified">KYC: Verified</option>
            <option value="rejected">KYC: Rejected</option>
          </select>

          <select
            value={licenseStatus}
            onChange={(e) => {
              setLicenseStatus(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="">Licence: All</option>
            <option value="pending">Licence: Pending</option>
            <option value="verified">Licence: Verified</option>
            <option value="rejected">Licence: Rejected</option>
          </select>

          <select
            value={vehicleStatus}
            onChange={(e) => {
              setVehicleStatus(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="">Vehicle: All</option>
            <option value="pending">Vehicle: Pending</option>
            <option value="verified">Vehicle: Verified</option>
            <option value="rejected">Vehicle: Rejected</option>
          </select>

          <select
            value={bankStatus}
            onChange={(e) => {
              setBankStatus(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            <option value="">Bank: All</option>
            <option value="pending">Bank: Pending</option>
            <option value="verified">Bank: Verified</option>
            <option value="rejected">Bank: Rejected</option>
          </select>
        </div>
      </div>

      <AlertBanner variant="error" message={error} />

      <div className="card-surface overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Fetching drivers..." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Driver</th>
                    <th className="px-5 py-3.5">Location</th>
                    <th className="px-5 py-3.5">KYC / Lic</th>
                    <th className="px-5 py-3.5">Veh / Bank</th>
                    <th className="px-5 py-3.5">Overall</th>
                    <th className="px-5 py-3.5">Account</th>
                    <th className="px-5 py-3.5 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-slate-400">
                        No drivers match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    items.map((drv) => {
                      const sum = drv.verification_summary || {};
                      return (
                        <tr key={drv.driver_id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5">
                            <p className="font-semibold text-slate-900">{drv.full_name}</p>
                            <p className="text-xs font-medium text-blue-600">{drv.driver_id}</p>
                            <p className="text-xs text-slate-500">
                              {drv.mobile_number} • {drv.email}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-600">
                            {drv.city}, {drv.state}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-col gap-1">
                              <StatusBadge status={sum.kyc} label={`KYC: ${sum.kyc}`} />
                              <StatusBadge status={sum.license} label={`Lic: ${sum.license}`} />
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-col gap-1">
                              <StatusBadge status={sum.vehicle} label={`Veh: ${sum.vehicle}`} />
                              <StatusBadge status={sum.bank} label={`Bank: ${sum.bank}`} />
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusBadge status={drv.registration_status} />
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusBadge status={drv.account_status} />
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <Link
                              to={`/admin/drivers/${drv.driver_id}`}
                              className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              Inspect
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5 text-xs text-slate-600">
              <span>
                Showing page <strong>{pagination.page}</strong> of{" "}
                <strong>{pagination.total_pages}</strong> ({pagination.total} drivers)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
