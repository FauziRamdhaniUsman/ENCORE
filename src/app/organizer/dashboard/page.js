"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

const thClass =
  "border-b border-[#39274b] p-4 text-left text-xs whitespace-nowrap text-[#bd83ff]";
const tdClass = "border-b border-[#39274b] p-4 text-[13px] text-[#eee5fa]";

// Efek kaca halus (sama dengan dashboard admin)
const glassClass =
  "border border-[#7544a6]/50 bg-gradient-to-br from-[#4a2a5c]/60 to-[#2a1a3d]/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md";

const panelClass = "rounded-[20px] border border-[#39274b] bg-[#1c1229] p-[28px]";

// Menu sidebar organizer
const menuItems = [
  { label: "Ringkasan", href: "/organizer/dashboard" },
  { label: "Manajemen Event", href: "/organizer/events" },
  { label: "Manajemen Petugas", href: "/organizer/staff" },
  { label: "Scan Tiket", href: "/organizer/checkin" },
];

function formatDateTimeWIB(isoString) {
  if (!isoString) return "-";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "-";

  const tanggal = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);

  const jam = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);

  return `${tanggal}, ${jam.replace(".", ":")} WIB`;
}

export default function OrganizerDashboard() {
  const router = useRouter();
  const pathname = usePathname();

  const [organizerName, setOrganizerName] = useState("Organizer");
  const [stats, setStats] = useState({
    totalOrders: 0,
    totalTickets: 0,
    totalRevenue: 0,
    checkedInTickets: 0,
    pendingCheckIn: 0,
  });

  const [eventReports, setEventReports] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        // 1. Verifikasi sesi login dan role organizer
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          router.replace("/login");
          return;
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .single();

        if (!profile || profile.role !== "organizer") {
          router.replace("/login");
          return;
        }

        if (profile.status !== "active") {
          await supabase.auth.signOut();
          router.replace("/login");
          return;
        }

        setOrganizerName(profile.organization || profile.name || "Organizer");

        // 2. Ambil semua event milik organizer ini
        const { data: myEvents } = await supabase
          .from("events")
          .select("id, title")
          .eq("organizer_id", user.id);

        if (!myEvents || myEvents.length === 0) {
          setLoading(false);
          return;
        }

        const eventIds = myEvents.map((ev) => ev.id);

        const eventTitleMap = Object.fromEntries(
          myEvents.map((ev) => [ev.id, ev.title])
        );

        // 3. Ambil seluruh tiket dan order
        const { data: ticketsData } = await supabase
          .from("tickets")
          .select(`
            id,
            event_id,
            order_id,
            checked_in,
            orders (
              id,
              buyer_name,
              buyer_email,
              total,
              payment_status,
              created_at
            )
          `)
          .in("event_id", eventIds);

        // Filter hanya tiket yang sudah dibayar
        const paidTickets = (ticketsData || []).filter(
          (t) => t.orders && t.orders.payment_status === "paid"
        );

        // 4. Kelompokkan order dan laporan event
        const uniqueOrdersMap = new Map();
        const reportMap = {};

        myEvents.forEach((ev) => {
          reportMap[ev.id] = {
            id: ev.id,
            name: ev.title,
            orderIds: new Set(),
            tickets: 0,
            revenue: 0,
            checkedIn: 0,
            firstSoldAt: null,
            lastSoldAt: null,
          };
        });

        paidTickets.forEach((ticket) => {
          const order = ticket.orders;
          const evId = ticket.event_id;

          if (!uniqueOrdersMap.has(order.id)) {
            uniqueOrdersMap.set(order.id, {
              ...order,
              concertTitle: eventTitleMap[evId] || "Event",
              ticketCount: 0,
              checkedInCount: 0,
            });
          }

          const orderEntry = uniqueOrdersMap.get(order.id);
          orderEntry.ticketCount += 1;

          if (ticket.checked_in) {
            orderEntry.checkedInCount += 1;
          }

          if (reportMap[evId]) {
            reportMap[evId].tickets += 1;

            if (ticket.checked_in) {
              reportMap[evId].checkedIn += 1;
            }

            if (order.created_at) {
              const orderTime = new Date(order.created_at).getTime();
              if (!Number.isNaN(orderTime)) {
                if (
                  !reportMap[evId].firstSoldAt ||
                  orderTime < new Date(reportMap[evId].firstSoldAt).getTime()
                ) {
                  reportMap[evId].firstSoldAt = order.created_at;
                }
                if (
                  !reportMap[evId].lastSoldAt ||
                  orderTime > new Date(reportMap[evId].lastSoldAt).getTime()
                ) {
                  reportMap[evId].lastSoldAt = order.created_at;
                }
              }
            }

            if (!reportMap[evId].orderIds.has(order.id)) {
              reportMap[evId].orderIds.add(order.id);
              reportMap[evId].revenue += Number(order.total || 0);
            }
          }
        });

        // 5. Hitung statistik
        const ordersList = Array.from(uniqueOrdersMap.values()).sort(
          (a, b) => new Date(b.created_at) - new Date(a.created_at)
        );

        const totalTickets = paidTickets.length;
        const checkedInTickets = paidTickets.filter((t) => t.checked_in).length;
        const totalRevenue = ordersList.reduce(
          (sum, ord) => sum + Number(ord.total || 0),
          0
        );

        setStats({
          totalOrders: ordersList.length,
          totalTickets,
          totalRevenue,
          checkedInTickets,
          pendingCheckIn: Math.max(0, totalTickets - checkedInTickets),
        });

        // 6. Laporan penjualan per event
        setEventReports(
          Object.values(reportMap).map((item) => ({
            id: item.id,
            name: item.name,
            orders: item.orderIds.size,
            tickets: item.tickets,
            revenue: item.revenue,
            checkedIn: item.checkedIn,
            firstSoldAt: item.firstSoldAt,
            lastSoldAt: item.lastSoldAt,
          }))
        );

        setRecentOrders(ordersList);
      } catch (error) {
        console.error("Gagal memuat dashboard organizer:", error);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  // Format harga rupiah
  const formatPrice = (price) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(price);

  // Filter Laporan Penjualan per Event berdasarkan kolom pencarian
  const filteredEventReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return eventReports;
    return eventReports.filter((ev) =>
      [ev.name, ev.id].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
    );
  }, [eventReports, search]);

  // Pencarian Riwayat Penjualan: pemesan, email, nama event, ID pesanan
  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return recentOrders;
    return recentOrders.filter((o) =>
      [o.buyer_name, o.buyer_email, o.concertTitle, o.id]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [recentOrders, search]);

  // EKSPOR LAPORAN KE EXCEL (.xlsx)
  const handleExportExcel = async () => {
    if (exporting) return;
    setExporting(true);

    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.utils.book_new();

      // Sheet 1: Laporan Penjualan per Event
      const eventRows =
        filteredEventReports.length > 0
          ? filteredEventReports.map((ev, index) => ({
              No: index + 1,
              "Nama Event": ev.name,
              "Total Pesanan": ev.orders,
              "Tiket Terjual": ev.tickets,
              "Total Pendapatan (Rp)": Number(ev.revenue || 0),
              "Sudah Check-in": ev.checkedIn,
              "Belum Check-in": Math.max(0, ev.tickets - ev.checkedIn),
              "Penjualan Pertama": formatDateTimeWIB(ev.firstSoldAt),
              "Penjualan Terakhir": formatDateTimeWIB(ev.lastSoldAt),
            }))
          : [
              {
                No: "-",
                "Nama Event": "Belum ada data penjualan event",
                "Total Pesanan": 0,
                "Tiket Terjual": 0,
                "Total Pendapatan (Rp)": 0,
                "Sudah Check-in": 0,
                "Belum Check-in": 0,
                "Penjualan Pertama": "-",
                "Penjualan Terakhir": "-",
              },
            ];

      const eventSheet = XLSX.utils.json_to_sheet(eventRows);
      eventSheet["!cols"] = [
        { wch: 6 },
        { wch: 36 },
        { wch: 15 },
        { wch: 15 },
        { wch: 24 },
        { wch: 16 },
        { wch: 16 },
        { wch: 24 },
        { wch: 24 },
      ];
      XLSX.utils.book_append_sheet(workbook, eventSheet, "Laporan per Event");

      // Sheet 2: Riwayat Penjualan (sesuai filter pencarian jika ada)
      const orderRows =
        filteredOrders.length > 0
          ? filteredOrders.map((ord, index) => ({
              No: index + 1,
              "ID Pesanan": ord.id,
              "Tanggal & Jam Pembelian": formatDateTimeWIB(ord.created_at),
              Pemesan: ord.buyer_name || "-",
              Email: ord.buyer_email || "-",
              Konser: ord.concertTitle || "-",
              "Jumlah Tiket": ord.ticketCount,
              "Total Pembayaran (Rp)": Number(ord.total || 0),
              "Status Check-in": `${ord.checkedInCount}/${ord.ticketCount} Tiket`,
            }))
          : [
              {
                No: "-",
                "ID Pesanan": "-",
                "Tanggal & Jam Pembelian": "-",
                Pemesan: "Belum ada transaksi",
                Email: "-",
                Konser: "-",
                "Jumlah Tiket": 0,
                "Total Pembayaran (Rp)": 0,
                "Status Check-in": "-",
              },
            ];

      const orderSheet = XLSX.utils.json_to_sheet(orderRows);
      orderSheet["!cols"] = [
        { wch: 6 },
        { wch: 38 },
        { wch: 25 },
        { wch: 24 },
        { wch: 28 },
        { wch: 32 },
        { wch: 14 },
        { wch: 22 },
        { wch: 18 },
      ];
      XLSX.utils.book_append_sheet(workbook, orderSheet, "Riwayat Penjualan");

      // Nama file otomatis menyertakan nama organizer & tanggal hari ini
      const safeName = organizerName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      const dateStamp = new Date().toISOString().slice(0, 10);

      XLSX.writeFile(
        workbook,
        `laporan-penjualan-${safeName || "organizer"}-${dateStamp}.xlsx`
      );
    } catch (error) {
      console.error("Gagal mengekspor Excel:", error);
      alert("Gagal mengekspor file Excel. Pastikan library 'xlsx' sudah terinstal.");
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="grid min-h-screen place-items-center bg-[#10091b] text-white"
      >
        <div className="flex flex-col items-center gap-5">
          <div className="relative h-14 w-14">
            <div className="absolute inset-0 rounded-full border-4 border-[#39274b]" />
            <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-[#bd83ff]" />
          </div>
          <p className="animate-pulse text-[15px] text-[#d9c7f2]">
            Memuat Dashboard ENCORE...
          </p>
        </div>
      </div>
    );
  }

  const statCards = [
    { label: "Total Pesanan", value: stats.totalOrders },
    { label: "Tiket Terjual", value: stats.totalTickets },
    { label: "Total Pendapatan", value: formatPrice(stats.totalRevenue) },
    { label: "Sudah Check-in", value: stats.checkedInTickets },
    { label: "Belum Check-in", value: stats.pendingCheckIn },
  ];

  return (
    <div className="flex min-h-screen bg-[#10091b] text-white">
      {/* SIDEBAR */}
      <aside className="sticky top-0 hidden h-screen w-[270px] shrink-0 flex-col border-r border-[#2a1c3d] bg-[#150d22] lg:flex">
        <div className="px-7 pt-8 pb-7">
          <h1 className="font-heading text-[28px] font-bold tracking-[3px] text-[#bd83ff]">
            ENCORE
          </h1>
          <p className="mt-1 text-sm text-[#d9c7f2]">Organizer</p>
        </div>

        <nav className="flex-1 space-y-1.5 px-4">
          {menuItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block rounded-xl px-5 py-3.5 text-[15px] transition ${
                  active
                    ? "border-l-2 border-[#bd83ff] bg-[#2a1b40] font-semibold text-white"
                    : "text-[#d9c7f2] hover:bg-white/5"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#2a1c3d] p-4">
          <button
            onClick={handleLogout}
            className="w-full rounded-xl border border-[#49316d] bg-[#281b39] py-3 text-sm font-semibold transition hover:border-[#a766e8]"
          >
            Keluar
          </button>
        </div>
      </aside>

      {/* KONTEN UTAMA */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* SEARCH + USER */}
        <div className="flex items-center justify-between gap-5 border-b border-[#2a1c3d] bg-[#0f0919] px-8 py-4 max-[700px]:px-5">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari event, pembeli, email, atau ID pesanan..."
            className="w-full max-w-[640px] rounded-xl border border-[#39274b] bg-transparent px-4 py-3 text-sm text-white placeholder:text-[#b9a9d0]/70 focus:border-[#a766e8] focus:outline-none"
          />
          <div className="flex shrink-0 items-center gap-3 max-[700px]:hidden">
            <span className="text-[15px]">{organizerName}</span>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-[#7a3fd1] font-bold">
              {organizerName.charAt(0).toUpperCase()}
            </span>
          </div>
        </div>

        {/* HERO UNGU */}
        <section className="bg-[#2c1a4a] px-10 pt-12 pb-32 max-[700px]:px-5">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <h2 className="font-heading text-[38px] font-bold leading-tight">
                Dashboard Organizer
              </h2>
              <p className="mt-3 text-lg text-[#e4d4fb]">
                Selamat datang, {organizerName}!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exporting}
                className="cursor-pointer rounded-xl border border-[#bd83ff]/40 bg-[#bd83ff] px-6 py-3.5 text-sm font-bold text-[#1a0b30] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? "Mengekspor..." : "Ekspor Laporan ke Excel"}
              </button>

              <Link
                href="/organizer/checkin"
                className="rounded-xl border border-[#bd83ff]/50 bg-[#1c1229]/80 px-6 py-3.5 text-sm font-bold text-[#e4d4fb] transition hover:border-[#bd83ff] hover:text-white"
              >
                Scan Tiket
              </Link>
            </div>
          </div>
        </section>

        {/* ISI (kartu statistik menumpuk di atas hero) */}
        <main className="-mt-20 flex-1 px-10 pb-12 max-[700px]:px-5">
          {/* Menu cepat untuk layar kecil */}
          <div className="mb-5 flex flex-wrap gap-2 lg:hidden">
            {menuItems.slice(1).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-[10px] border border-[#49316d] bg-[#281b39] px-4 py-2.5 text-[13px] font-bold"
              >
                {item.label}
              </Link>
            ))}
          </div>

          {/* STATISTIK */}
          <section className="mb-8 grid grid-cols-5 gap-5 max-[1280px]:grid-cols-3 max-[900px]:grid-cols-2 max-[600px]:grid-cols-1">
            {statCards.map((card) => (
              <div
                key={card.label}
                className={`${glassClass} rounded-[20px] p-6`}
              >
                <span className="text-[13px] text-[#d9c7f2]">{card.label}</span>
                <h3 className="mt-4 mb-0 font-heading text-[26px] font-bold text-[#c58aff]">
                  {card.value}
                </h3>
              </div>
            ))}
          </section>

          {/* LAPORAN PENJUALAN PER EVENT */}
          <section className={`${panelClass} mb-8`}>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="mt-0 font-heading text-2xl font-bold">
                  Laporan Penjualan per Event
                </h2>
                <p className="mt-1 mb-0 text-[#b9a9d0]">
                  Ringkasan performa dan waktu penjualan event milikmu.
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exporting}
                className="cursor-pointer rounded-xl border border-[#7544a6]/60 bg-[#2a1a3d] px-4 py-2.5 text-xs font-semibold text-[#e4d4fb] transition hover:border-[#bd83ff] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {exporting ? "Mengekspor..." : "Unduh Excel (.xlsx)"}
              </button>
            </div>

            {filteredEventReports.length === 0 ? (
              <div className="rounded-[10px] bg-[#160e21] p-[35px] text-center text-[#b9a9d0]">
                {search
                  ? "Tidak ada event yang cocok dengan pencarianmu."
                  : "Belum ada data penjualan event milikmu."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse">
                  <thead>
                    <tr>
                      <th className={thClass}>Nama Event</th>
                      <th className={thClass}>Pesanan</th>
                      <th className={thClass}>Tiket Terjual</th>
                      <th className={thClass}>Pendapatan</th>
                      <th className={thClass}>Penjualan Pertama</th>
                      <th className={thClass}>Penjualan Terakhir</th>
                      <th className={thClass}>Sudah Check-in</th>
                      <th className={thClass}>Belum Check-in</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEventReports.map((event) => (
                      <tr key={event.id}>
                        <td className={tdClass}>{event.name}</td>
                        <td className={tdClass}>{event.orders}</td>
                        <td className={tdClass}>{event.tickets}</td>
                        <td className={tdClass}>{formatPrice(event.revenue)}</td>
                        <td className={`${tdClass} whitespace-nowrap text-xs text-[#d9c7f2]`}>
                          {formatDateTimeWIB(event.firstSoldAt)}
                        </td>
                        <td className={`${tdClass} whitespace-nowrap text-xs text-[#d9c7f2]`}>
                          {formatDateTimeWIB(event.lastSoldAt)}
                        </td>
                        <td className={tdClass}>
                          <span className="rounded-[20px] bg-[#183d30] px-2.5 py-1.5 text-[11px] whitespace-nowrap text-[#65e5a4]">
                            {event.checkedIn}
                          </span>
                        </td>
                        <td className={tdClass}>
                          <span className="rounded-[20px] bg-[#49351d] px-2.5 py-1.5 text-[11px] whitespace-nowrap text-[#ffc76a]">
                            {event.tickets - event.checkedIn}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* RIWAYAT PENJUALAN */}
          <section className={panelClass}>
            <h2 className="mt-0 font-heading text-2xl font-bold">
              Riwayat Penjualan
            </h2>
            <p className="mb-6 text-[#b9a9d0]">
              Daftar transaksi tiket event milikmu yang berhasil dibayar.
            </p>

            {filteredOrders.length === 0 ? (
              <div className="rounded-[10px] bg-[#160e21] p-[35px] text-center text-[#b9a9d0]">
                {search
                  ? "Tidak ada transaksi yang cocok dengan pencarianmu."
                  : "Belum ada transaksi yang berhasil."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] border-collapse">
                  <thead>
                    <tr>
                      <th className={thClass}>Waktu Pembelian</th>
                      <th className={thClass}>Pemesan</th>
                      <th className={thClass}>Email</th>
                      <th className={thClass}>Konser</th>
                      <th className={thClass}>Jumlah Tiket</th>
                      <th className={thClass}>Total Pembayaran</th>
                      <th className={thClass}>Status Check-in</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => (
                      <tr key={order.id}>
                        <td className={`${tdClass} whitespace-nowrap text-xs text-[#d9c7f2]`}>
                          {formatDateTimeWIB(order.created_at)}
                        </td>
                        <td className={tdClass}>{order.buyer_name || "-"}</td>
                        <td className={tdClass}>{order.buyer_email || "-"}</td>
                        <td className={tdClass}>{order.concertTitle}</td>
                        <td className={tdClass}>{order.ticketCount}</td>
                        <td className={tdClass}>
                          {formatPrice(Number(order.total || 0))}
                        </td>
                        <td className={tdClass}>
                          {order.checkedInCount === order.ticketCount &&
                          order.ticketCount > 0 ? (
                            <span className="rounded-[20px] bg-[#183d30] px-2.5 py-1.5 text-[11px] whitespace-nowrap text-[#65e5a4]">
                              Sudah Check-in ({order.checkedInCount}/{order.ticketCount})
                            </span>
                          ) : (
                            <span className="rounded-[20px] bg-[#49351d] px-2.5 py-1.5 text-[11px] whitespace-nowrap text-[#ffc76a]">
                              Belum Check-in ({order.checkedInCount}/{order.ticketCount})
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}