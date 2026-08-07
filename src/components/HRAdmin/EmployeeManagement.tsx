import { useState, useEffect } from "react";
import { Users, Plus, Search, Shield, ArrowUpDown } from "lucide-react";
import { supabase } from "../../lib/supabase";
import type { Profile, ClearanceTier } from "../../lib/types";
import Modal from "../shared/Modal";
import ClearanceBadge from "../shared/ClearanceBadge";
import { CLEARANCE_HIERARCHY } from "../../lib/types";

export default function EmployeeManagement() {
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [sortField, setSortField] = useState<"name" | "clearance_tier" | "created_at">("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [form, setForm] = useState({
    name: "",
    email: "",
    clearance_tier: "all_staff" as ClearanceTier,
    role: "employee" as "employee" | "hr_admin",
  });
  const [formError, setFormError] = useState("");
  const [formLoading, setFormLoading] = useState(false);

  const fetchEmployees = async () => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .order(sortField, { ascending: sortDir === "asc" });
    if (data) setEmployees(data as Profile[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchEmployees();
  }, [sortField, sortDir]);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFormLoading(true);

    if (!form.name.trim() || !form.email.trim()) {
      setFormError("Name and email are required.");
      setFormLoading(false);
      return;
    }

    const { data, error } = await supabase.functions.invoke("create-employee", {
      body: {
        name: form.name.trim(),
        email: form.email.trim(),
        clearance_tier: form.clearance_tier,
        role: form.role,
      },
    });

    if (error) {
      setFormError("Failed to create employee. Check the email is not already in use.");
      setFormLoading(false);
      return;
    }

    setTempPassword(data.temporary_password);
    setForm({ name: "", email: "", clearance_tier: "all_staff", role: "employee" });
    setFormLoading(false);
    fetchEmployees();
  };

  const handleClearanceChange = async (employeeId: string, newTier: ClearanceTier) => {
    const { error } = await supabase
      .from("profiles")
      .update({ clearance_tier: newTier })
      .eq("id", employeeId);

    if (!error) {
      setEmployees((prev) =>
        prev.map((e) =>
          e.id === employeeId ? { ...e, clearance_tier: newTier } : e
        )
      );
    }
  };

  const filtered = employees.filter(
    (e) =>
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.email?.toLowerCase().includes(search.toLowerCase()) ||
      e.employee_id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
            <Users className="w-5 h-5 text-secondary" />
            Employee Management
          </h1>
          <p className="text-sm text-muted mt-0.5">
            {employees.length} employee{employees.length !== 1 ? "s" : ""}
          </p>
        </div>
        <button
          onClick={() => {
            setShowCreate(true);
            setTempPassword(null);
          }}
          className="flex items-center gap-2 px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create Employee
        </button>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email, or ID…"
          className="w-full max-w-xs pl-9 pr-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all"
        />
      </div>

      {/* Table */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th
                className="text-left px-4 py-3 text-muted font-medium cursor-pointer hover:text-foreground transition-colors"
                onClick={() => toggleSort("name")}
              >
                <div className="flex items-center gap-1">
                  Name
                  <ArrowUpDown className="w-3 h-3" />
                </div>
              </th>
              <th className="text-left px-4 py-3 text-muted font-medium">Email</th>
              <th className="text-left px-4 py-3 text-muted font-medium">Employee ID</th>
              <th
                className="text-left px-4 py-3 text-muted font-medium cursor-pointer hover:text-foreground transition-colors"
                onClick={() => toggleSort("clearance_tier")}
              >
                <div className="flex items-center gap-1">
                  Clearance
                  <ArrowUpDown className="w-3 h-3" />
                </div>
              </th>
              <th className="text-left px-4 py-3 text-muted font-medium">Role</th>
              <th className="text-left px-4 py-3 text-muted font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-muted">
                  Loading…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-muted">
                  No employees found. Create your first one to get started.
                </td>
              </tr>
            ) : (
              filtered.map((emp, i) => (
                <tr
                  key={emp.id}
                  className={`border-b border-border/50 ${i % 2 === 0 ? "bg-surface" : "bg-surface-low/30"}`}
                >
                  <td className="px-4 py-3 font-medium text-foreground">{emp.name}</td>
                  <td className="px-4 py-3 text-muted">{emp.email || "—"}</td>
                  <td className="px-4 py-3 text-muted font-mono text-xs">{emp.employee_id}</td>
                  <td className="px-4 py-3">
                    <select
                      value={emp.clearance_tier}
                      onChange={(e) =>
                        handleClearanceChange(emp.id, e.target.value as ClearanceTier)
                      }
                      className="bg-surface border border-border rounded px-2 py-1 text-xs text-foreground focus:border-secondary outline-none cursor-pointer"
                    >
                      <option value="all_staff">All Staff</option>
                      <option value="management">Management</option>
                      <option value="executive">Executive</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <span className="capitalize text-xs text-muted">
                      {emp.role.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1 text-xs ${
                        emp.is_active ? "text-success" : "text-destructive"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${emp.is_active ? "bg-success" : "bg-destructive"}`} />
                      {emp.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Modal */}
      <Modal
        open={showCreate}
        onClose={() => {
          setShowCreate(false);
          setTempPassword(null);
        }}
        title={tempPassword ? "Employee Created" : "Create Employee"}
      >
        {tempPassword ? (
          <div className="space-y-4">
            <p className="text-sm text-foreground">
              Account created successfully. Share these credentials with the employee
              securely out-of-band.
            </p>
            <div className="bg-surface-low border border-border rounded-lg p-4 space-y-2">
              <div>
                <span className="text-xs text-muted">Email</span>
                <p className="text-sm text-foreground font-medium">{form.email}</p>
              </div>
              <div>
                <span className="text-xs text-muted">Temporary Password</span>
                <p className="text-sm text-foreground font-mono font-bold text-warning">
                  {tempPassword}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted">
              This password will not be shown again.
            </p>
            <button
              onClick={() => {
                setShowCreate(false);
                setTempPassword(null);
              }}
              className="w-full px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm text-muted mb-1.5">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full name"
                required
                className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-sm text-muted mb-1.5">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="email@company.com"
                required
                className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-sm text-muted mb-1.5">Clearance Tier</label>
              <select
                value={form.clearance_tier}
                onChange={(e) =>
                  setForm({ ...form, clearance_tier: e.target.value as ClearanceTier })
                }
                className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground focus:border-secondary outline-none"
              >
                <option value="all_staff">All Staff</option>
                <option value="management">Management</option>
                <option value="executive">Executive</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-muted mb-1.5">Role</label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as "employee" | "hr_admin" })
                }
                className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground focus:border-secondary outline-none"
              >
                <option value="employee">Employee</option>
                <option value="hr_admin">HR Admin</option>
              </select>
            </div>

            {formError && (
              <p className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-md">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={formLoading}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all disabled:opacity-50 cursor-pointer"
            >
              {formLoading ? (
                <div className="w-4 h-4 border-2 border-background border-t-transparent rounded-full animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {formLoading ? "Creating…" : "Create Employee"}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}