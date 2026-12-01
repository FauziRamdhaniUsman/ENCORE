"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

const menus = [
  { label: "Tiket Event", href: "/buyer/tickets", icon: "▣" },
  { label: "Transaksi", href: "/buyer/orders", icon: "▤" },
  { label: "Profil", href: "/buyer/profile", icon: "♙" },
];

// Liquid Glass utama (seperti kartu statistik di Admin Dashboard)
const card =
  "box-border rounded-[22px] border border-[#a78bfa]/20 bg-[linear-gradient(145deg,rgba(49,33,82,0.42)_0%,rgba(20,14,36,0.68)_100%)] shadow-[0_12px_36px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl";

const actionBtn =
  "mt-2.5 flex min-h-[43px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] border text-sm font-semibold backdrop-blur-md transition duration-200";

const tabBase =
  "inline-flex shrink-0 items-center gap-[9px] rounded-full border px-[18px] py-3 text-[13px] font-semibold backdrop-blur-md transition duration-200";

const tabIdle =
  "border-white/10 bg-white/[0.04] text-[#c9bdd8] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-[#a78bfa]/50 hover:bg-white/[0.09] hover:text-white";

const tabActive =
  "border-[#c4b5fd]/45 bg-[linear-gradient(135deg,rgba(139,92,246,0.65),rgba(109,40,217,0.45))] text-white shadow-[0_6px_22px_rgba(139,92,246,0.35),inset_0_1px_0_rgba(255,255,255,0.28)]";

// Kartu kecil di dalam Ringkasan Akun
const summaryCard =
  "mt-3 flex flex-col gap-2.5 rounded-[16px] border border-white/10 bg-[linear-gradient(145deg,rgba(255,255,255,0.06)_0%,rgba(255,255,255,0.02)_100%)] p-[17px] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-md";

export default function BuyerAccountLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);

  const loadAccount = useCallback(async () => {
    try {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (!authUser) {
        router.replace("/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", authUser.id)
        .single();

      if (!profile || profile.role !== "buyer") {
        router.replace("/login");
        return;
      }

      setUser({
        ...profile,
        name: profile.full_name || profile.name || "Buyer ENCORE",
        email: profile.email || authUser.email,
        avatar: profile.avatar_url || profile.avatar || "",
      });

      const { data: ordersData, error } = await supabase
        .from("orders")
        .select("id, payment_status")
        .eq("buyer_id", authUser.id);

      if (!error && ordersData) {
        setOrders(ordersData);
      }
    } catch (error) {
      console.error("Gagal memuat akun:", error);
      router.replace("/login");
    }
  }, [router]);

  useEffect(() => {
    loadAccount();

    window.addEventListener("encore-profile-updated", loadAccount);

    return () => {
      window.removeEventListener("encore-profile-updated", loadAccount);
    };
  }, [loadAccount]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem("encoreCurrentUser");
    localStorage.removeItem("encoreRememberEmail");
    router.push("/login");
  };

  if (!user) {
    return (
      <div className="grid min-h-[60vh] place-items-center bg-[#090611] text-white">
        Memuat akun ENCORE...
      </div>
    );
  }

  const initial = (user.name || "B").charAt(0).toUpperCase();

  const successfulOrders = orders.filter((order) =>
    ["paid", "success", "settlement"].includes(
      String(order.payment_status || "").toLowerCase()
    )
  ).length;

  return (
    <main className="relative isolate box-border min-h-screen overflow-x-clip bg-[#090611] px-[5%] py-[65px] text-white max-[600px]:px-[15px] max-[600px]:py-[25px]">
      {/* AMBIENT GLOW DI BELAKANG KACA AGAR EFEK LIQUID GLASS TERLIHAT HIDUP */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-[12%] -z-10 h-[380px] w-[380px] rounded-full bg-[#7c3aed]/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-[8%] bottom-[10%] -z-10 h-[420px] w-[420px] rounded-full bg-[#a855f7]/15 blur-[140px]"
      />

      <div className="mx-auto grid max-w-[1450px] grid-cols-[348px_minmax(0,1fr)] items-start gap-7 max-[950px]:grid-cols-1">
        {/* SIDEBAR PROFIL */}
        <aside className="flex flex-col gap-[22px]">
          <section className={`${card} px-5 py-[30px] text-center`}>
            <div className="mx-auto mb-4 grid size-[78px] place-items-center overflow-hidden rounded-full border border-white/25 bg-[linear-gradient(135deg,#a66aff,#6334a0)] text-[28px] font-extrabold text-white shadow-[0_8px_24px_rgba(139,92,246,0.4)]">
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt="Foto profil"
                  className="size-full object-cover"
                />
              ) : (
                initial
              )}
            </div>

            <h2 className="mb-1 text-[21px] font-bold text-white [overflow-wrap:anywhere]">
              {user.name || "Buyer ENCORE"}
            </h2>

            <p className="mb-6 text-[13px] text-[#c4bbd6] [overflow-wrap:anywhere]">
              {user.email}
            </p>

            <Link
              href="/buyer/profile"
              className={`${actionBtn} border-[#a78bfa]/25 bg-[linear-gradient(135deg,rgba(139,92,246,0.22),rgba(139,92,246,0.1))] text-[#e2ccff] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:border-[#c4b5fd]/50 hover:bg-[linear-gradient(135deg,rgba(139,92,246,0.35),rgba(139,92,246,0.2))] hover:text-white`}
            >
              ✎ Edit Profil
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className={`${actionBtn} border-rose-400/20 bg-[linear-gradient(135deg,rgba(244,63,94,0.18),rgba(244,63,94,0.08))] text-[#ffa4b6] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] hover:border-rose-400/45 hover:bg-[linear-gradient(135deg,rgba(244,63,94,0.28),rgba(244,63,94,0.15))] hover:text-white`}
            >
              ↪ Keluar
            </button>
          </section>

          {/* RINGKASAN AKUN */}
          <section className={`${card} p-[22px]`}>
            <h3 className="mb-[17px] text-[17px] font-bold text-white">
              Ringkasan Akun
            </h3>

            <div className={summaryCard}>
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-[#c4bbd6]">
                  Total Pesanan
                </span>
                <span className="text-[#c4b5fd]">▦</span>
              </div>

              <strong className="text-[23px] font-bold text-white">
                {orders.length}
              </strong>
            </div>

            <div className={summaryCard}>
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-[#c4bbd6]">
                  Transaksi Berhasil
                </span>
                <span className="text-[#c4b5fd]">▣</span>
              </div>

              <strong className="text-[23px] font-bold text-white">
                {successfulOrders}
              </strong>
            </div>
          </section>
        </aside>

        {/* KONTEN UTAMA */}
        <section className="min-w-0">
          {/* NAVIGASI TAB */}
          <nav className="mb-[22px] flex flex-wrap gap-[9px] max-[600px]:flex-nowrap max-[600px]:overflow-x-auto">
            {menus.map((item) => (
              <Link
                href={item.href}
                key={item.href}
                className={`${tabBase} ${
                  pathname === item.href ? tabActive : tabIdle
                }`}
              >
                <span>{item.icon}</span>
                {item.label}
              </Link>
            ))}
          </nav>

          {/* KARTU KONTEN */}
          <div
            className={`${card} min-h-[520px] p-[30px] max-[600px]:px-4 max-[600px]:py-[22px]`}
          >
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}