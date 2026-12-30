"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import AdminSidebar from "../../components/AdminSidebar";
import { db } from "../../lib/firebase";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "../../lib/firebase";

type PaymentType = "all" | "donation" | "registration";

interface Payment {
  id: string;
  reference: string;
  type: "donation" | "registration";
  name: string;
  email: string;
  amount: number;
  currency: string;
  status: string;
  statusMessage: string;
  eventTitle?: string;
  eventId?: string;
  paymentMethod: string;
  paymentType: string;
  country?: string | null;
  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
  gatewayResponse?: string;
  channel?: string;
}

export default function AdminDonationsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [filteredPayments, setFilteredPayments] = useState<Payment[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<PaymentType>("all");
  const [eventFilter, setEventFilter] = useState("all");
  const [eventOptions, setEventOptions] = useState<{ value: string; label: string }[]>([]);

  async function fetchPayments() {
    try {
      const { collection, getDocs, query, orderBy } = await import("firebase/firestore");

      // Fetch donations
      const donationsRef = collection(db, "donations");
      const donationsQ = query(donationsRef, orderBy("createdAt", "desc"));
      const donationsSnapshot = await getDocs(donationsQ);

      const donationsData: Payment[] = [];
      donationsSnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        donationsData.push({
          id: docSnap.id,
          reference: data.reference,
          type: "donation",
          name: data.donorName || "Anonymous",
          email: data.donorEmail || "",
          amount: data.amount ?? 0,
          currency: data.currency || "USD",
          status: data.status || "pending",
          statusMessage: data.statusMessage || "",
          paymentMethod: data.paymentMethod || "unknown",
          paymentType: data.paymentType || "one-time",
          createdAt: data.createdAt?.toDate(),
          updatedAt: data.updatedAt?.toDate(),
          gatewayResponse: data.gatewayResponse,
          channel: data.channel,
        });
      });

      // Fetch event registrations
      const registrationsRef = collection(db, "registrations");
      const registrationsQ = query(registrationsRef, orderBy("createdAt", "desc"));
      const registrationsSnapshot = await getDocs(registrationsQ);

      const registrationsData: Payment[] = [];
      registrationsSnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        registrationsData.push({
          id: docSnap.id,
          reference: data.paystackReference || data.reference || docSnap.id,
          type: "registration",
          name: data.participantName || "",
          email: data.participantEmail || "",
          amount: data.amount ?? 0,
          currency: data.currency || "KES",
          status: data.status || "pending_payment",
          statusMessage: data.paymentError || "",
          eventTitle: data.eventTitle || "",
          eventId: data.eventId || "",
          paymentMethod: "paystack",
          paymentType: "event_registration",
          country: data.country || null,
          paidAt: data.paidAt?.toDate(),
          createdAt: data.createdAt?.toDate(),
          updatedAt: data.updatedAt?.toDate(),
        });
      });

      const allPayments = [...donationsData, ...registrationsData].sort(
        (a, b) => {
          const aDate = a.createdAt?.getTime() ?? 0;
          const bDate = b.createdAt?.getTime() ?? 0;
          return bDate - aDate;
        },
      );

      const eventLabels: { value: string; label: string }[] = [];
      const seen = new Set<string>();
      registrationsData.forEach((p) => {
        if (p.eventTitle && !seen.has(p.eventTitle)) {
          seen.add(p.eventTitle);
          eventLabels.push({ value: p.eventTitle, label: p.eventTitle });
        }
      });

      setEventOptions(eventLabels);
      setPayments(allPayments);
      console.log(
        `Payments loaded: ${allPayments.length} (donations: ${donationsData.length}, registrations: ${registrationsData.length})`,
      );
    } catch (error) {
      console.error("Error fetching payments:", error);
    } finally {
      setLoading(false);
    }
  }

  const filterPayments = useCallback(() => {
    let filtered = payments;

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.email.toLowerCase().includes(term) ||
          p.reference.toLowerCase().includes(term) ||
          (p.eventTitle && p.eventTitle.toLowerCase().includes(term)),
      );
    }

    if (statusFilter !== "all") {
      filtered = filtered.filter((p) => p.status === statusFilter);
    }

    if (typeFilter !== "all") {
      filtered = filtered.filter((p) => p.type === typeFilter);
    }

    if (eventFilter !== "all") {
      filtered = filtered.filter(
        (p) => p.eventTitle === eventFilter,
      );
    }

    setFilteredPayments(filtered);
  }, [payments, searchTerm, statusFilter, typeFilter, eventFilter]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);

      if (!u) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      try {
        const { doc, getDoc } = await import("firebase/firestore");
        const userDocRef = doc(db, "users", u.uid);
        const snapshot = await getDoc(userDocRef);
        const data = snapshot.exists() ? snapshot.data() : null;
        const adminStatus = Boolean(data?.role === "admin");
        setIsAdmin(adminStatus);

        if (!adminStatus) {
          setLoading(false);
        }
      } catch (error) {
        console.error("Error fetching admin profile:", error);
        setIsAdmin(false);
        setLoading(false);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (isAdmin) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchPayments();
    }
  }, [isAdmin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    filterPayments();
  }, [searchTerm, statusFilter, typeFilter, eventFilter, payments, filterPayments]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "success":
      case "paid":
        return "bg-green-100 text-green-800";
      case "failed":
        return "bg-red-100 text-red-800";
      case "pending":
      case "pending_payment":
        return "bg-yellow-100 text-yellow-800";
      case "cancelled":
        return "bg-gray-100 text-gray-800";
      default:
        return "bg-blue-100 text-blue-800";
    }
  };

  const getTypeColor = (type: "donation" | "registration") => {
    return type === "registration"
      ? "bg-blue-50 text-blue-700 border-blue-100"
      : "bg-slate-50 text-slate-700 border-slate-100";
  };

  const getTypeLabel = (type: "donation" | "registration") => {
    return type === "registration" ? "Event Registration" : "Donation";
  };

  const formatCurrency = (amount: number, currency: string) => {
    if (currency === "KES") {
      return `KSh ${amount.toFixed(2)}`;
    }
    return `$${amount.toFixed(2)}`;
  };

  const getEventStats = useMemo(() => {
    const byEvent = new Map<string, { count: number; total: number }>();
    payments.forEach((p) => {
      if (p.type === "registration" && p.eventTitle) {
        const existing = byEvent.get(p.eventTitle) || { count: 0, total: 0 };
        byEvent.set(p.eventTitle, {
          count: existing.count + 1,
          total: existing.total + p.amount,
        });
      }
    });
    return byEvent;
  }, [payments]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFDF9]">
        <div className="rounded-2xl bg-white px-8 py-6 shadow-lg">
          <p className="font-medium text-slate-600">Checking permissions...</p>
        </div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFDF9]">
        <div className="rounded-2xl bg-white px-8 py-6 shadow-lg">
          <p className="font-medium text-red-600">
            {!user ? "You must be signed in to access the admin section." : "Access denied. Your account must be assigned role: \"admin\" in Firestore."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <AdminSidebar />

      <main className="ml-0 lg:ml-64 min-h-screen bg-[#F8FAFC] p-8 pt-20 lg:pt-8">
        <div className="mb-8">
          <h1 className="text-4xl font-black text-slate-900">Payments &amp; Registrations</h1>
          <p className="mt-2 text-slate-600">
            View and manage all donations and event registrations.
          </p>
        </div>

        {/* Filters */}
        <div className="rounded-3xl bg-white p-6 shadow-lg mb-6">
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Search</label>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by name, email, reference, or event..."
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 text-slate-900"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Filter by Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 text-slate-900"
              >
                <option value="all">All Statuses</option>
                <option value="success">Success</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="pending_payment">Pending Payment</option>
                <option value="failed">Failed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Filter by Type</label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as PaymentType)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 text-slate-900"
              >
                <option value="all">All Types</option>
                <option value="donation">Donation</option>
                <option value="registration">Event Registration</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Filter by Event</label>
              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 text-slate-900"
              >
                <option value="all">All Events</option>
                {eventOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="rounded-2xl bg-white p-6 shadow-lg">
            <p className="text-sm font-bold text-slate-600">Total Payments</p>
            <p className="text-3xl font-black text-slate-900 mt-2">{payments.length}</p>
          </div>
          <div className="rounded-2xl bg-green-50 p-6 shadow-lg">
            <p className="text-sm font-bold text-green-600">Successful / Paid</p>
            <p className="text-3xl font-black text-green-700 mt-2">
              {payments.filter((p) => p.status === "success" || p.status === "paid").length}
            </p>
          </div>
          <div className="rounded-2xl bg-yellow-50 p-6 shadow-lg">
            <p className="text-sm font-bold text-yellow-600">Pending</p>
            <p className="text-3xl font-black text-yellow-700 mt-2">
              {payments.filter((p) => p.status === "pending" || p.status === "pending_payment").length}
            </p>
          </div>
          <div className="rounded-2xl bg-red-50 p-6 shadow-lg">
            <p className="text-sm font-bold text-red-600">Failed</p>
            <p className="text-3xl font-black text-red-700 mt-2">
              {payments.filter((p) => p.status === "failed").length}
            </p>
          </div>
        </div>

        {eventOptions.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-8">
            {Array.from(getEventStats.entries()).map(([eventTitle, stats]) => (
              <div
                key={eventTitle}
                className="rounded-2xl bg-blue-50 p-6 shadow-lg border border-blue-100"
              >
                <p className="text-sm font-bold text-blue-700 truncate">
                  {eventTitle}
                </p>
                <p className="text-2xl font-black text-slate-900 mt-1">
                  {stats.count} registration{stats.count !== 1 ? "s" : ""}
                </p>
                <p className="text-xs font-medium text-blue-600 mt-1">
                  {formatCurrency(stats.total, "KES")} collected
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Payments Table */}
        <div className="rounded-3xl bg-white shadow-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Reference</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Donor / Participant</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Amount</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Event</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-bold text-slate-600 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-8 text-center text-slate-500">
                      No payments found
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((payment) => (
                    <tr key={payment.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-mono font-bold text-slate-900">{payment.reference}</div>
                        {payment.statusMessage && (
                          <div className="text-xs text-slate-500 mt-1">{payment.statusMessage}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-slate-900">{payment.name}</div>
                        <div className="text-xs text-slate-500">{payment.email}</div>
                        {payment.country && (
                          <div className="text-xs text-slate-400 mt-1">{payment.country}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-emerald-700">
                          {formatCurrency(payment.amount, payment.currency)}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {payment.eventTitle ? (
                          <div className="text-sm text-slate-700 truncate max-w-[160px]">
                            {payment.eventTitle}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 text-xs font-bold rounded-full border ${getTypeColor(payment.type)}`}
                        >
                          {getTypeLabel(payment.type)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2 py-1 text-xs font-bold rounded-full ${getStatusColor(payment.status)}`}>
                          {payment.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-slate-900">
                          {payment.createdAt ? new Date(payment.createdAt).toLocaleDateString() : "N/A"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {payment.createdAt ? new Date(payment.createdAt).toLocaleTimeString() : ""}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <a
                          href="https://dashboard.paystack.com/#/transactions"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#0055b8] hover:text-[#003d7a] font-bold text-xs"
                        >
                          View in Paystack
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
