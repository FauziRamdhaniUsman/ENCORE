"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

const thClass =
  "border-b border-[#39274b] p-[15px] text-left text-[13px] font-bold text-[#bd83ff]";

const tdClass =
  "border-b border-[#39274b] p-[15px] text-left text-[13px] text-[#eee5fa]";

const cardClass = "rounded-[15px] border border-[#39274b] bg-[#1c1229]";

// Efek kaca halus (sama gaya dengan tombol Keluar)
const glassClass =
  "border border-[#7544a6]/50 bg-gradient-to-br from-[#4a2a5c]/60 to-[#2a1a3d]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md";

const inputClass =
  "rounded-[9px] border border-[#39274b] bg-[#160e21] px-3 py-2 text-[13px] text-white outline-none focus:border-[#bd83ff]";

const navItems = [
  { href: "#ringkasan", label: "Ringkasan" },
  { href: "#pemasukan", label: "Pemasukan" },
  { href: "#organizer", label: "Persetujuan Organizer" },
  { href: "#event", label: "Manajemen Event" },
  { href: "#pengguna", label: "Daftar Pengguna" },
];

// ---------- HELPER RENTANG PERIODE ----------
const toYMD = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;

// offset 0 = periode ini, -1 = periode sebelumnya
const getRange = (now, periode, offset = 0) => {
  let start, end;

  if (periode === "minggu") {
    const day = (now.getDay() + 6) % 7; // Senin = 0
    start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - day + offset * 7
    );
    end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  } else if (periode === "bulan") {
    start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  } else {
    start = new Date(now.getFullYear() + offset, 0, 1);
    end = new Date(now.getFullYear() + offset, 11, 31);
  }

  return { from: toYMD(start), to: toYMD(end) };
};

export default function AdminDashboard() {
  const router = useRouter();

  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [eventsCount, setEventsCount] = useState(0);
  const [orders, setOrders] = useState([]);
  const [adminName, setAdminName] = useState("Admin");
  const [loading, setLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [deletingEventId, setDeletingEventId] = useState(null);

  // UI + filter pemasukan
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showAllIncome, setShowAllIncome] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [activeNav, setActiveNav] = useState("#ringkasan");
  const [selectedRowId, setSelectedRowId] = useState(null);
  const [now, setNow] = useState(null);

  useEffect(() => {
    setNow(new Date());
  }, []);

  useEffect(() => {
    let mounted = true;

    const loadAdminData = async () => {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          router.replace("/login");
          return;
        }

        const { data: adminProfile, error: profileError } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .single();

        if (
          profileError ||
          !adminProfile ||
          adminProfile.role !== "admin"
        ) {
          router.replace("/login");
          return;
        }

        if (!mounted) return;

        setAdminName(adminProfile.name || "Admin");

        const [profilesRes, eventsRes, ordersRes, ticketsRes] =
          await Promise.all([
            supabase
              .from("profiles")
              .select("*")
              .order("created_at", { ascending: false }),

            supabase
              .from("events")
              .select(
                "id, title, artist, event_date, location, venue, status, organizer_id, created_at"
              )
              .order("created_at", { ascending: false }),

            supabase.from("orders").select("*"),

            supabase.from("tickets").select("event_id"),
          ]);

        if (!mounted) return;

        // DATA PENGGUNA
        if (profilesRes.error) {
          console.error("Gagal mengambil pengguna:", profilesRes.error);
        } else {
          setUsers(profilesRes.data || []);
        }

        // DATA EVENT DAN NAMA ORGANIZER
        if (eventsRes.error) {
          console.error("Gagal mengambil event:", eventsRes.error);
          setEvents([]);
        } else {
          const profiles = profilesRes.data || [];
          const tickets = ticketsRes.data || [];

          const eventList = (eventsRes.data || []).map((event) => {
            const organizer = profiles.find(
              (profile) => profile.id === event.organizer_id
            );

            const ticketCount = tickets.filter(
              (ticket) => ticket.event_id === event.id
            ).length;

            return {
              ...event,
              organizerName: organizer?.name || "Organizer tidak ditemukan",
              ticketCount,
            };
          });

          setEvents(eventList);
          setEventsCount(eventList.length);
        }

        if (ticketsRes.error) {
          console.error("Gagal mengambil tiket:", ticketsRes.error);
        }

        // DATA TRANSAKSI BERHASIL
        if (ordersRes.data) {
          setOrders(
            ordersRes.data.filter(
              (order) =>
                (order.payment_status || order.payment_ststus) === "paid"
            )
          );
        } else if (ordersRes.error) {
          console.error("Gagal mengambil transaksi:", ordersRes.error);
        }
      } catch (error) {
        console.error("Gagal membaca data admin:", error);
      } finally {
        if (mounted) {
          setLoading(false);
          setEventsLoading(false);
        }
      }
    };

    loadAdminData();

    return () => {
      mounted = false;
    };
  }, [router]);

  // SETUJUI ATAU TOLAK ORGANIZER
  const updateOrganizer = async (userId, newStatus) => {
    setMessage("");

    const { error } = await supabase
      .from("profiles")
      .update({ status: newStatus })
      .eq("id", userId);

    if (error) {
      alert("Gagal memperbarui status: " + error.message);
      return;
    }

    setUsers((prev) =>
      prev.map((user) =>
        user.id === userId ? { ...user, status: newStatus } : user
      )
    );

    setMessage(
      newStatus === "active"
        ? "Organizer berhasil disetujui."
        : "Pendaftaran Organizer ditolak."
    );
  };

  // HAPUS EVENT OLEH ADMIN
  const handleDeleteEvent = async (event) => {
    if (event.ticketCount > 0) {
      alert(
        "Event tidak dapat dihapus karena sudah memiliki tiket yang tercatat."
      );
      return;
    }

    const confirmed = window.confirm(
      `Apakah kamu yakin ingin menghapus event "${event.title}"?\n\nEvent yang dihapus tidak dapat dikembalikan.`
    );

    if (!confirmed) return;

    setDeletingEventId(event.id);

    try {
      const { data, error } = await supabase.rpc("admin_remove_event", {
        p_event_id: event.id,
      });

      if (error) {
        alert("Gagal menghapus event:\n" + error.message);
        return;
      }

      setEvents((prev) => prev.filter((item) => item.id !== event.id));
      setEventsCount((prev) => Math.max(0, prev - 1));

      alert(data?.message || "Event berhasil dihapus.");
    } catch (error) {
      console.error("Gagal menghapus event:", error);
      alert("Terjadi kesalahan saat menghapus event.");
    } finally {
      setDeletingEventId(null);
    }
  };

  // TOTAL PENDAPATAN
  const totalRevenue = orders.reduce(
    (total, order) => total + Number(order.total || 0),
    0
  );

  // ORGANIZER MENUNGGU PERSETUJUAN
  const pendingOrganizers = users.filter(
    (user) => user.role === "organizer" && user.status === "pending"
  );

  // FORMAT RUPIAH
  const formatPrice = (price) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(price);

  // ---------- TABEL PEMASUKAN ----------
  // Catatan: nama kolom order (event_id, user_id/buyer_id, created_at, id)
  // disesuaikan dengan tabel "orders" kamu. Kalau beda, ubah di sini.
  const incomeRows = useMemo(() => {
    return orders
      .map((order) => {
        const event = events.find((e) => e.id === order.event_id);
        const buyer = users.find(
          (u) => u.id === (order.user_id || order.buyer_id)
        );

        return {
          id: order.id,
          date: order.created_at || null,
          eventTitle: event?.title || "-",
          buyerName: buyer?.name || "-",
          total: Number(order.total || 0),
        };
      })
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  }, [orders, events, users]);

  const filteredIncome = useMemo(() => {
    const q = search.trim().toLowerCase();

    return incomeRows.filter((row) => {
      const day = row.date ? String(row.date).slice(0, 10) : "";

      if (dateFrom && (!day || day < dateFrom)) return false;
      if (dateTo && (!day || day > dateTo)) return false;

      if (q) {
        const haystack =
          `${row.id} ${row.eventTitle} ${row.buyerName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [incomeRows, search, dateFrom, dateTo]);

  const filteredTotal = filteredIncome.reduce((sum, row) => sum + row.total, 0);
  const visibleIncome = showAllIncome
    ? filteredIncome
    : filteredIncome.slice(0, 10);

  // ---------- KARTU RINGKASAN PERIODE ----------
  const periodCards = useMemo(() => {
    if (!now) return [];

    const sumRange = (r) =>
      incomeRows
        .filter((row) => {
          const day = row.date ? String(row.date).slice(0, 10) : "";
          return day && day >= r.from && day <= r.to;
        })
        .reduce((sum, row) => sum + row.total, 0);

    return [
      { key: "minggu", label: "Minggu ini", prevLabel: "minggu lalu" },
      { key: "bulan", label: "Bulan ini", prevLabel: "bulan lalu" },
      { key: "tahun", label: "Tahun ini", prevLabel: "tahun lalu" },
    ].map((p) => {
      const range = getRange(now, p.key, 0);
      const current = sumRange(range);
      const previous = sumRange(getRange(now, p.key, -1));
      const percent =
        previous === 0 ? null : ((current - previous) / previous) * 100;

      return { ...p, range, current, percent };
    });
  }, [incomeRows, now]);

  const formatDate = (value) =>
    value ? new Date(value).toLocaleDateString("id-ID") : "-";

  // EXPORT KE EXCEL
  const handleExportExcel = async () => {
    if (filteredIncome.length === 0) {
      alert("Tidak ada data pemasukan untuk diekspor.");
      return;
    }

    setExporting(true);

    try {
      const XLSX = await import("xlsx");

      const rows = filteredIncome.map((row, index) => ({
        No: index + 1,
        Tanggal: formatDate(row.date),
        "ID Pesanan": String(row.id),
        Event: row.eventTitle,
        Pembeli: row.buyerName,
        "Total (Rp)": row.total,
      }));

      rows.push({
        No: "",
        Tanggal: "",
        "ID Pesanan": "",
        Event: "",
        Pembeli: "TOTAL",
        "Total (Rp)": filteredTotal,
      });

      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet["!cols"] = [
        { wch: 5 },
        { wch: 14 },
        { wch: 38 },
        { wch: 30 },
        { wch: 24 },
        { wch: 16 },
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Pemasukan");

      const today = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(workbook, `pemasukan-encore-${today}.xlsx`);
    } catch (error) {
      console.error("Gagal ekspor Excel:", error);
      alert("Gagal mengekspor ke Excel. Pastikan paket xlsx sudah terpasang.");
    } finally {
      setExporting(false);
    }
  };

  // LOGOUT
  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem("encoreCurrentUser");
    router.push("/login");
  };

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#10091b] text-white">
        Memuat dashboard admin...
      </main>
    );
  }

  const stats = [
    { label: "Total Pengguna", value: users.length },
    { label: "Total Konser", value: eventsCount },
    { label: "Total Transaksi", value: orders.length },
    { label: "Total Pendapatan", value: formatPrice(totalRevenue) },
  ];

  return (
    <div className="min-h-screen bg-[#10091b] text-white [&_button]:transition-transform [&_button:active:not(:disabled)]:scale-[0.96]">
      {/* OVERLAY MOBILE */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#39274b] bg-[#160e21] transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-6 py-6">
          <span className="font-heading text-xl font-bold tracking-[2px] text-[#bd83ff]">
            ENCORE
          </span>
          <p className="mt-1 text-xs text-[#b9a9d0]">Administration</p>
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => {
                setActiveNav(item.href);
                setSidebarOpen(false);
              }}
              className={`block rounded-[9px] border-l-[3px] px-3 py-2.5 text-sm transition active:scale-[0.97] ${
                activeNav === item.href
                  ? "border-[#bd83ff] bg-[#2a1a3d] font-semibold text-white"
                  : "border-transparent text-[#d8c3ed] hover:bg-[#241531] hover:text-white"
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="border-t border-[#39274b] p-4">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full cursor-pointer rounded-[9px] border border-[#7544a6] bg-[#38203f] px-4 py-2.5 text-sm text-white transition hover:bg-[#492a52]"
          >
            Keluar
          </button>
        </div>
      </aside>

      {/* KONTEN UTAMA */}
      <div className="lg:ml-64">
        {/* TOP BAR */}
        <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-[#39274b] bg-[#10091b]/95 px-6 py-3 backdrop-blur max-[750px]:px-4">
          <button
            type="button"
            aria-label="Buka menu"
            onClick={() => setSidebarOpen(true)}
            className="cursor-pointer rounded-lg border border-[#39274b] px-3 py-2 text-sm text-[#d8c3ed] lg:hidden"
          >
            Menu
          </button>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pemasukan (event, pembeli, ID pesanan)"
            className={`${inputClass} w-full max-w-md`}
          />

          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-[#b9a9d0] max-[480px]:hidden">
              {adminName}
            </span>
            <div className="grid h-9 w-9 place-items-center rounded-full bg-[#7544a6] text-sm font-bold">
              {adminName.charAt(0).toUpperCase()}
            </div>
          </div>
        </div>

        {/* HEADER UNGU */}
        <header
          id="ringkasan"
          className="bg-[#2b1850] px-10 pt-9 pb-24 max-[750px]:px-5"
        >
          <div className="flex items-center justify-between gap-5 max-[750px]:flex-col max-[750px]:items-start">
            <div>
              <h1 className="font-heading text-[30px] font-bold">
                Admin Dashboard
              </h1>
              <p className="mt-1 text-[#d8c3ed]">
                Selamat datang, {adminName}!
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting}
              className="cursor-pointer rounded-[9px] bg-[#bd83ff] px-5 py-3 text-sm font-bold text-[#10091b] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {exporting ? "Mengekspor..." : "Ekspor Pemasukan ke Excel"}
            </button>
          </div>
        </header>

        <main className="px-10 pb-12 max-[750px]:px-5">
          {/* STATISTIK */}
          <section className="-mt-14 mb-[30px] grid grid-cols-4 gap-[18px] max-[1100px]:grid-cols-2 max-[480px]:grid-cols-1">
            {stats.map((stat) => (
              <div key={stat.label} className={`${glassClass} rounded-[15px] p-6`}>
                <span className="block text-[13px] text-[#b9a9d0]">
                  {stat.label}
                </span>
                <strong className="mt-3.5 block text-[26px] text-[#c58aff]">
                  {stat.value}
                </strong>
              </div>
            ))}
          </section>

          {/* PEMASUKAN */}
          <section id="pemasukan" className={`${cardClass} mb-[25px] scroll-mt-20 p-6`}>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="mt-0 font-heading text-xl font-bold">
                  Pemasukan
                </h2>
                <p className="mt-1 text-[13px] text-[#b9a9d0]">
                  Daftar transaksi yang sudah dibayar. Filter di sini juga
                  berlaku untuk file Excel.
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs text-[#b9a9d0]">
                  Dari
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className={`${inputClass} mt-1 block`}
                  />
                </label>
                <label className="text-xs text-[#b9a9d0]">
                  Sampai
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className={`${inputClass} mt-1 block`}
                  />
                </label>
                {(dateFrom || dateTo || search) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom("");
                      setDateTo("");
                      setSearch("");
                    }}
                    className="cursor-pointer rounded-[9px] border border-[#39274b] px-3 py-2 text-[13px] text-[#d8c3ed] hover:bg-[#2a1a3d]"
                  >
                    Reset filter
                  </button>
                )}
              </div>
            </div>

            {/* RINGKASAN PERIODE */}
            <div className="mb-5 grid grid-cols-3 gap-4 max-[750px]:grid-cols-1">
              {periodCards.map((card) => {
                const isActive =
                  dateFrom === card.range.from && dateTo === card.range.to;

                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        setDateFrom("");
                        setDateTo("");
                      } else {
                        setDateFrom(card.range.from);
                        setDateTo(card.range.to);
                      }
                    }}
                    className={`${glassClass} cursor-pointer rounded-[15px] p-5 text-left !transition-all duration-300 hover:brightness-110 ${
                      isActive
                        ? "!border-[#bd83ff] !from-[#6a3a8f]/70 !to-[#3a2255]/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_0_20px_rgba(189,131,255,0.25)]"
                        : ""
                    }`}
                  >
                    <span className="block text-[13px] text-[#b9a9d0]">
                      {card.label}
                    </span>
                    <strong className="mt-2 block text-[22px] text-[#c58aff]">
                      {formatPrice(card.current)}
                    </strong>
                    <span
                      className={`mt-1 block text-xs ${
                        card.percent === null
                          ? "text-[#b9a9d0]"
                          : card.percent >= 0
                            ? "text-[#65e5a4]"
                            : "text-[#ff9a9a]"
                      }`}
                    >
                      {card.percent === null
                        ? `Belum ada data ${card.prevLabel}`
                        : `${card.percent >= 0 ? "▲" : "▼"} ${Math.abs(
                            card.percent
                          ).toFixed(1)}% dari ${card.prevLabel}`}
                    </span>
                  </button>
                );
              })}
            </div>

            {filteredIncome.length === 0 ? (
              <div className="rounded-[10px] bg-[#160e21] p-[30px] text-center text-sm text-[#b9a9d0]">
                Tidak ada transaksi yang cocok dengan filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] border-collapse">
                  <thead>
                    <tr>
                      <th className={thClass}>Tanggal</th>
                      <th className={thClass}>ID Pesanan</th>
                      <th className={thClass}>Event</th>
                      <th className={thClass}>Pembeli</th>
                      <th className={`${thClass} text-right`}>Total</th>
                    </tr>
                  </thead>

                  <tbody>
                    {visibleIncome.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() =>
                          setSelectedRowId((prev) =>
                            prev === row.id ? null : row.id
                          )
                        }
                        className={`cursor-pointer transition-colors ${
                          selectedRowId === row.id
                            ? "bg-[#33204d]"
                            : "hover:bg-[#241531]"
                        }`}
                      >
                        <td className={tdClass}>{formatDate(row.date)}</td>
                        <td className={tdClass}>
                          {String(row.id).slice(0, 8)}
                        </td>
                        <td className={tdClass}>{row.eventTitle}</td>
                        <td className={tdClass}>{row.buyerName}</td>
                        <td className={`${tdClass} text-right font-semibold`}>
                          {formatPrice(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>

                  <tfoot>
                    <tr>
                      <td
                        colSpan="4"
                        className={`${tdClass} font-bold text-[#bd83ff]`}
                      >
                        Total ({filteredIncome.length} transaksi)
                      </td>
                      <td
                        className={`${tdClass} text-right font-bold text-[#c58aff]`}
                      >
                        {formatPrice(filteredTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {filteredIncome.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllIncome((prev) => !prev)}
                className="mt-4 cursor-pointer rounded-[9px] border border-[#39274b] px-4 py-2 text-[13px] text-[#d8c3ed] hover:bg-[#2a1a3d]"
              >
                {showAllIncome
                  ? "Tampilkan 10 terbaru saja"
                  : `Tampilkan semua (${filteredIncome.length})`}
              </button>
            )}
          </section>

          {/* PERSETUJUAN ORGANIZER */}
          <section id="organizer" className={`${cardClass} mb-[25px] scroll-mt-20 p-6`}>
            <div className="mb-5 flex items-center justify-between gap-[15px]">
              <div>
                <h2 className="mt-0 font-heading text-xl font-bold">
                  Persetujuan Organizer
                </h2>

                <p className="mt-1 text-[13px] text-[#b9a9d0]">
                  Periksa dan kelola pendaftaran penyelenggara konser.
                </p>
              </div>

              <span className="rounded-[20px] bg-[#49351d] px-[13px] py-2 text-xs whitespace-nowrap text-[#ffc76a]">
                {pendingOrganizers.length} Menunggu
              </span>
            </div>

            {message && (
              <div className="mb-[18px] rounded-lg bg-[#183d30] p-[13px] text-sm text-[#65e5a4]">
                {message}
              </div>
            )}

            {pendingOrganizers.length === 0 ? (
              <div className="rounded-[10px] bg-[#160e21] p-[30px] text-center text-sm text-[#b9a9d0]">
                Tidak ada pendaftaran Organizer yang menunggu persetujuan.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] border-collapse">
                  <thead>
                    <tr>
                      <th className={thClass}>Nama</th>
                      <th className={thClass}>Organisasi</th>
                      <th className={thClass}>Email</th>
                      <th className={thClass}>Tanggal Daftar</th>
                      <th className={thClass}>Aksi</th>
                    </tr>
                  </thead>

                  <tbody>
                    {pendingOrganizers.map((user) => (
                      <tr key={user.id}>
                        <td className={tdClass}>{user.name}</td>
                        <td className={tdClass}>{user.organization || "-"}</td>
                        <td className={tdClass}>{user.email}</td>
                        <td className={tdClass}>{formatDate(user.created_at)}</td>
                        <td className={tdClass}>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="cursor-pointer rounded-[7px] border-0 bg-[#18794e] px-3 py-2 text-[11px] font-medium text-white transition hover:brightness-110"
                              onClick={() => updateOrganizer(user.id, "active")}
                            >
                              Setujui
                            </button>

                            <button
                              type="button"
                              className="cursor-pointer rounded-[7px] border-0 bg-[#923c4b] px-3 py-2 text-[11px] font-medium text-white transition hover:brightness-110"
                              onClick={() => updateOrganizer(user.id, "rejected")}
                            >
                              Tolak
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* MANAJEMEN EVENT */}
          <section id="event" className={`${cardClass} mb-[25px] scroll-mt-20 p-6`}>
            <h2 className="mt-0 font-heading text-xl font-bold">
              Manajemen Event
            </h2>

            <p className="mt-1 mb-5 text-[13px] text-[#b9a9d0]">
              Lihat dan kelola seluruh event yang dibuat oleh Organizer.
            </p>

            <div className="mb-5 rounded-lg border border-[#7544a6] bg-[#241531] p-4 text-[13px] text-[#d8c3ed]">
              Admin hanya dapat menghapus event yang belum memiliki tiket
              tercatat. Event yang sudah memiliki tiket tidak dapat dihapus
              agar data pembelian tetap aman.
            </div>

            {eventsLoading ? (
              <p className="py-6 text-center text-sm text-[#b9a9d0]">
                Memuat daftar event...
              </p>
            ) : events.length === 0 ? (
              <div className="rounded-[10px] bg-[#160e21] p-[30px] text-center text-sm text-[#b9a9d0]">
                Belum ada event yang terdaftar.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] border-collapse">
                  <thead>
                    <tr>
                      <th className={thClass}>Nama Event</th>
                      <th className={thClass}>Organizer</th>
                      <th className={thClass}>Tanggal</th>
                      <th className={thClass}>Jumlah Tiket</th>
                      <th className={thClass}>Status</th>
                      <th className={thClass}>Aksi</th>
                    </tr>
                  </thead>

                  <tbody>
                    {events.map((event) => (
                      <tr key={event.id}>
                        <td className={tdClass}>
                          <div className="font-semibold">{event.title}</div>
                          <div className="mt-1 text-xs text-[#b9a9d0]">
                            {event.artist || event.venue || "-"}
                          </div>
                        </td>

                        <td className={tdClass}>{event.organizerName}</td>
                        <td className={tdClass}>{formatDate(event.event_date)}</td>
                        <td className={tdClass}>{event.ticketCount} tiket</td>

                        <td className={tdClass}>
                          <span
                            className={`inline-block rounded-[20px] px-2.5 py-1.5 text-[11px] ${
                              event.status === "active"
                                ? "bg-[#183d30] text-[#65e5a4]"
                                : "bg-[#48232b] text-[#ff9a9a]"
                            }`}
                          >
                            {event.status === "active" ? "Aktif" : "Dibatalkan"}
                          </span>
                        </td>

                        <td className={tdClass}>
                          {event.ticketCount > 0 ? (
                            <button
                              type="button"
                              disabled
                              title="Event sudah memiliki tiket dan tidak dapat dihapus."
                              className="cursor-not-allowed rounded-[7px] bg-[#49351d] px-3 py-2 text-[11px] text-[#ffc76a] opacity-80"
                            >
                              Tidak dapat dihapus
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={deletingEventId === event.id}
                              onClick={() => handleDeleteEvent(event)}
                              className="cursor-pointer rounded-[7px] border-0 bg-[#923c4b] px-3 py-2 text-[11px] font-medium text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {deletingEventId === event.id
                                ? "Menghapus..."
                                : "Hapus Event"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* DAFTAR PENGGUNA */}
          <section id="pengguna" className={`${cardClass} mb-[25px] scroll-mt-20 p-6`}>
            <h2 className="mt-0 font-heading text-xl font-bold">
              Daftar Pengguna
            </h2>

            <p className="mt-1 mb-4 text-[13px] text-[#b9a9d0]">
              Pantau akun yang terdaftar di ENCORE.
            </p>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] border-collapse">
                <thead>
                  <tr>
                    <th className={thClass}>Nama</th>
                    <th className={thClass}>Email</th>
                    <th className={thClass}>Role</th>
                    <th className={thClass}>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td className={tdClass}>{user.name}</td>
                      <td className={tdClass}>{user.email}</td>
                      <td className={tdClass}>{user.role}</td>

                      <td className={tdClass}>
                        <span
                          className={`inline-block rounded-[20px] px-2.5 py-1.5 text-[11px] ${
                            user.status === "active"
                              ? "bg-[#183d30] text-[#65e5a4]"
                              : user.status === "pending"
                                ? "bg-[#49351d] text-[#ffc76a]"
                                : "bg-[#48232b] text-[#ff9a9a]"
                          }`}
                        >
                          {user.status === "active"
                            ? "Aktif"
                            : user.status === "pending"
                              ? "Menunggu"
                              : "Ditolak"}
                        </span>
                      </td>
                    </tr>
                  ))}

                  {users.length === 0 && (
                    <tr>
                      <td colSpan="4" className={tdClass}>
                        Belum ada pengguna terdaftar.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}