"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "../../../lib/supabase";

const inputClass =
  "mt-2 block w-full rounded-xl border border-[#39274b] bg-[#120b1f] p-3.5 text-[14px] text-white outline-none transition placeholder:text-[#b9a9d0]/60 focus:border-[#a766e8]";

const primaryBtn =
  "cursor-pointer rounded-xl bg-[#a766e8] px-5 py-3 text-[13px] font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60";

const panelClass =
  "rounded-[20px] border border-[#39274b] bg-[#1c1229] p-[28px]";

// Menu sidebar organizer
const menuItems = [
  { label: "Ringkasan", href: "/organizer/dashboard" },
  { label: "Manajemen Event", href: "/organizer/events" },
  { label: "Manajemen Petugas", href: "/organizer/staff" },
  { label: "Scan Tiket", href: "/organizer/checkin" },
];

export default function StaffManagementPage() {
  const router = useRouter();
  const pathname = usePathname();

  const [organizer, setOrganizer] = useState(null);
  const [myEvents, setMyEvents] = useState([]);
  const [staff, setStaff] = useState([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [eventIds, setEventIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const fetchStaffAndEvents = async (organizerId) => {
    // 1. Ambil daftar event milik organizer dari Supabase
    const { data: eventsData } = await supabase
      .from("events")
      .select("id, title")
      .eq("organizer_id", organizerId)
      .order("created_at", { ascending: false });

    const eventsList = eventsData || [];
    setMyEvents(eventsList);

    // 2. Ambil daftar petugas check-in milik organizer
    const { data: staffProfiles, error: staffError } = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "checkin")
      .eq("organizer_id", organizerId)
      .order("created_at", { ascending: false });

    if (staffError) {
      console.error("Gagal memuat data petugas:", staffError);
      return;
    }

    const profilesList = staffProfiles || [];

    // 3. Ambil penugasan event dari tabel 'event_staff'
    if (profilesList.length > 0) {
      const staffIds = profilesList.map((s) => s.id);
      const { data: assignments } = await supabase
        .from("event_staff")
        .select("staff_id, event_id")
        .in("staff_id", staffIds);

      const enrichedStaff = profilesList.map((person) => {
        const assignedIds = (assignments || [])
          .filter((a) => a.staff_id === person.id)
          .map((a) => a.event_id);

        return {
          ...person,
          eventIds: assignedIds,
        };
      });

      setStaff(enrichedStaff);
    } else {
      setStaff([]);
    }
  };

  useEffect(() => {
    const initPage = async () => {
      try {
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

        setOrganizer(profile);
        await fetchStaffAndEvents(user.id);
      } catch (err) {
        console.error("Error init staff page:", err);
      } finally {
        setLoading(false);
      }
    };

    initPage();
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!name.trim() || !email.trim() || !password) {
      setMessage("Semua data wajib diisi.");
      return;
    }

    if (password.length < 6) {
      setMessage("Password minimal 6 karakter.");
      return;
    }

    if (eventIds.length === 0) {
      setMessage("Pilih minimal satu event.");
      return;
    }

    setSubmitting(true);
    const normalizedEmail = email.trim().toLowerCase();

    try {
      // Client sementara agar sesi login Organizer saat ini tidak tertimpa
      const tempSupabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        }
      );

      // 1. Daftarkan akun petugas ke Supabase Auth
      const { data: signUpData, error: signUpError } =
        await tempSupabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              name: name.trim(),
              role: "checkin",
            },
          },
        });

      if (signUpError) {
        if (signUpError.message.toLowerCase().includes("already registered")) {
          setMessage("Email sudah digunakan oleh akun lain.");
        } else {
          setMessage("Gagal mendaftarkan akun: " + signUpError.message);
        }
        return;
      }

      // Cek jika email ternyata sudah terdaftar sebelumnya (identities kosong)
      if (
        signUpData?.user &&
        Array.isArray(signUpData.user.identities) &&
        signUpData.user.identities.length === 0
      ) {
        setMessage("Email sudah terdaftar. Gunakan email lain untuk petugas baru.");
        return;
      }

      const newUserId = signUpData?.user?.id;
      if (!newUserId) {
        setMessage("Gagal membuat akun petugas.");
        return;
      }

      // 2. Simpan/perbarui profil petugas di tabel 'profiles'
      const { error: profileError } = await supabase.from("profiles").upsert(
        [
          {
            id: newUserId,
            name: name.trim(),
            email: normalizedEmail,
            role: "checkin",
            status: "active",
            organizer_id: organizer.id,
          },
        ],
        { onConflict: "id" }
      );

      if (profileError) {
        if (profileError.message.includes("profiles_id_fkey")) {
          setMessage(
            "Gagal menyimpan profil: Pastikan opsi 'Confirm Email' di Supabase Auth sudah dimatikan agar akun petugas langsung aktif."
          );
        } else {
          setMessage("Gagal menyimpan profil petugas: " + profileError.message);
        }
        return;
      }

      // 3. Simpan relasi event yang ditugaskan ke tabel 'event_staff'
      const staffAssignments = eventIds.map((evId) => ({
        staff_id: newUserId,
        event_id: evId,
      }));

      const { error: assignError } = await supabase
        .from("event_staff")
        .insert(staffAssignments);

      if (assignError) {
        setMessage(
          "Akun dibuat, namun gagal menyimpan tugas event: " +
            assignError.message
        );
        return;
      }

      await fetchStaffAndEvents(organizer.id);

      setName("");
      setEmail("");
      setPassword("");
      setEventIds([]);
      setMessage("Akun petugas berhasil dibuat.");
    } catch (err) {
      console.error("Add staff error:", err);
      setMessage("Terjadi kesalahan saat membuat akun petugas.");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleEvent = (id) => {
    setEventIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
  };

  const toggleStatus = async (staffUser) => {
    const nextStatus = staffUser.status === "active" ? "inactive" : "active";

    const { error } = await supabase
      .from("profiles")
      .update({ status: nextStatus })
      .eq("id", staffUser.id);

    if (error) {
      setMessage("Gagal mengubah status petugas: " + error.message);
      return;
    }

    setStaff((prev) =>
      prev.map((user) =>
        user.id === staffUser.id ? { ...user, status: nextStatus } : user
      )
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#10091b] text-white">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#a766e8] border-t-transparent" />
        <p className="mt-4 text-sm text-[#d9c7f2]">Memuat Manajemen Petugas...</p>
      </div>
    );
  }

  const organizerName = organizer?.organization || organizer?.name || "Organizer";
  const eventTitleMap = Object.fromEntries(myEvents.map((ev) => [ev.id, ev.title]));
  const isError =
    message.startsWith("Gagal") ||
    message.startsWith("Semua") ||
    message.startsWith("Password") ||
    message.startsWith("Pilih") ||
    message.startsWith("Email") ||
    message.startsWith("Terjadi") ||
    message.startsWith("Akun dibuat, namun");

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
        {/* HERO UNGU */}
        <section className="bg-[#2c1a4a] px-10 pt-12 pb-28 max-[700px]:px-5">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <h2 className="font-heading text-[38px] font-bold leading-tight">
                Manajemen Petugas
              </h2>
              <p className="mt-3 text-lg text-[#e4d4fb]">
                Kelola petugas check-in untuk event {organizerName}.
              </p>
            </div>

            <Link
              href="/organizer/dashboard"
              className="rounded-xl border border-[#bd83ff]/60 px-6 py-3.5 text-sm font-bold transition hover:bg-white/10"
            >
              Kembali ke Dashboard
            </Link>
          </div>
        </section>

        <main className="-mt-16 flex-1 px-10 pb-12 max-[700px]:px-5">
          {/* Menu cepat untuk layar kecil */}
          <div className="mb-5 flex flex-wrap gap-2 lg:hidden">
            {menuItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-[10px] border border-[#49316d] bg-[#281b39] px-4 py-2.5 text-[13px] font-bold"
              >
                {item.label}
              </Link>
            ))}
          </div>

          {/* FORM TAMBAH PETUGAS */}
          <section className={panelClass}>
            <h2 className="font-heading text-2xl font-bold">
              Tambah Petugas Baru
            </h2>
            <p className="mt-1 mb-2 text-[#b9a9d0]">
              Buat akun petugas dan tentukan event yang boleh mereka scan.
            </p>

            <form onSubmit={handleAddStaff}>
              <div className="mt-5 grid grid-cols-3 gap-5 max-[1000px]:grid-cols-1">
                <div>
                  <label className="text-sm font-medium text-[#d9c7f2]">
                    Nama Petugas
                  </label>
                  <input
                    className={inputClass}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium text-[#d9c7f2]">
                    Email
                  </label>
                  <input
                    className={inputClass}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="petugas@email.com"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium text-[#d9c7f2]">
                    Password
                  </label>
                  <input
                    className={inputClass}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                  />
                </div>
              </div>

              <h3 className="mt-7 font-heading text-base font-bold">
                Pilih Event Petugas
              </h3>

              <div className="mt-3">
                {myEvents.length === 0 ? (
                  <p className="text-sm text-[#b9a9d0]">
                    Kamu belum memiliki event. Buat event terlebih dahulu di
                    menu Manajemen Event.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {myEvents.map((event) => {
                      const checked = eventIds.includes(event.id);
                      return (
                        <label
                          key={event.id}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm transition ${
                            checked
                              ? "border-[#a766e8] bg-[#2a1b40]"
                              : "border-[#39274b] bg-[#160e21] hover:border-[#6b4a99]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleEvent(event.id)}
                            className="accent-[#a766e8]"
                          />
                          {event.title}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {message && (
                <p
                  className={`mt-5 text-sm ${
                    isError ? "text-[#ffc76a]" : "text-[#65e5a4]"
                  }`}
                >
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className={`${primaryBtn} mt-6`}
              >
                {submitting ? "Menyimpan..." : "+ Tambahkan Petugas"}
              </button>
            </form>
          </section>

          {/* DAFTAR PETUGAS */}
          <section className={`${panelClass} mt-8`}>
            <h2 className="font-heading text-2xl font-bold">
              Daftar Petugas ({staff.length})
            </h2>
            <p className="mt-1 mb-6 text-[#b9a9d0]">
              Petugas yang nonaktif tidak bisa masuk untuk scan tiket.
            </p>

            {staff.length === 0 ? (
              <div className="rounded-[10px] bg-[#160e21] p-[35px] text-center text-[#b9a9d0]">
                Belum ada petugas yang ditambahkan.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-5 max-[1100px]:grid-cols-1">
                {staff.map((user) => {
                  const active = user.status === "active";
                  return (
                    <article
                      key={user.id}
                      className="rounded-2xl border border-[#39274b] bg-[#160e21] p-5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate font-heading text-lg font-bold">
                            {user.name}
                          </h3>
                          <p className="truncate text-sm text-[#b9a9d0]">
                            {user.email}
                          </p>
                        </div>

                        <span
                          className={`shrink-0 rounded-[20px] px-2.5 py-1.5 text-[11px] whitespace-nowrap ${
                            active
                              ? "bg-[#183d30] text-[#65e5a4]"
                              : "bg-[#49351d] text-[#ffc76a]"
                          }`}
                        >
                          {active ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>

                      <p className="mt-4 text-xs text-[#bd83ff]">
                        Event ditugaskan ({user.eventIds.length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {user.eventIds.length === 0 ? (
                          <span className="text-sm text-[#b9a9d0]">-</span>
                        ) : (
                          user.eventIds.map((id) => (
                            <span
                              key={id}
                              className="rounded-lg bg-[#2a1b40] px-2.5 py-1 text-xs text-[#eee5fa]"
                            >
                              {eventTitleMap[id] || "Event"}
                            </span>
                          ))
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleStatus(user)}
                        className={`mt-5 cursor-pointer rounded-xl border px-4 py-2.5 text-[13px] font-bold transition ${
                          active
                            ? "border-[#49316d] bg-[#281b39] hover:border-[#a766e8]"
                            : "border-transparent bg-[#a766e8] hover:brightness-110"
                        }`}
                      >
                        {active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}