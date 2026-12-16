// app/user/profile/edit/page.jsx
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Save, KeyRound, User } from "lucide-react";

import { getToken } from "../../../../lib/api";
import { API_BASE } from "../../../../lib/event-utils";

function ProfileEditContent() {
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "password" ? "password" : "info";

  const [tab, setTab] = useState(initialTab);

  // ===== State: Info Pribadi =====
  const [info, setInfo] = useState({ full_name: "", email: "", phone: "" });
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [savingInfo, setSavingInfo] = useState(false);
  const [errorInfo, setErrorInfo] = useState("");
  const [messageInfo, setMessageInfo] = useState("");

  // ===== State: Password =====
  const [pwd, setPwd] = useState({
    old_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [savingPwd, setSavingPwd] = useState(false);
  const [errorPwd, setErrorPwd] = useState("");
  const [messagePwd, setMessagePwd] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const token = getToken();
        const res = await fetch(`${API_BASE}/profile/me`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.message || "Gagal memuat profil");

        const data = json?.data || json || {};
        if (active) {
          setInfo({
            full_name: data.full_name || data.name || "",
            email: data.email || "",
            phone: data.phone || "",
          });
        }
      } catch (e) {
        if (active) setErrorInfo(e.message || "Gagal memuat profil");
      } finally {
        if (active) setLoadingInfo(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const submitInfo = async (e) => {
    e.preventDefault();
    setSavingInfo(true);
    setErrorInfo("");
    setMessageInfo("");
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/profile/me`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(info),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || "Gagal menyimpan profil");
      setMessageInfo("Profil berhasil disimpan.");
    } catch (err) {
      setErrorInfo(err.message || "Gagal menyimpan profil");
    } finally {
      setSavingInfo(false);
    }
  };

  const submitPwd = async (e) => {
    e.preventDefault();
    setErrorPwd("");
    setMessagePwd("");

    if (pwd.new_password !== pwd.confirm_password) {
      setErrorPwd("Konfirmasi password tidak sama.");
      return;
    }
    if (pwd.new_password.length < 8) {
      setErrorPwd("Password baru minimal 8 karakter.");
      return;
    }

    setSavingPwd(true);
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE}/profile/me/password`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          old_password: pwd.old_password,
          new_password: pwd.new_password,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || "Gagal mengubah password");
      setMessagePwd("Password berhasil diubah.");
      setPwd({ old_password: "", new_password: "", confirm_password: "" });
    } catch (err) {
      setErrorPwd(err.message || "Gagal mengubah password");
    } finally {
      setSavingPwd(false);
    }
  };

  const tabBtn = (id, label, Icon) => {
    const active = tab === id;
    return (
      <button
        type="button"
        onClick={() => setTab(id)}
        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
          active
            ? "bg-[#FDF0F4] text-[#C2607A] ring-1 ring-[#F4BBC9]"
            : "text-[#8C8388] hover:bg-[#F3F4F6] hover:text-[#1F1A1C]"
        }`}
      >
        <Icon size={15} />
        {label}
      </button>
    );
  };

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:px-6">
      <Link
        href="/user/profile"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#8C8388] transition hover:text-[#C2607A]"
      >
        <ArrowLeft size={16} />
        Kembali ke profil
      </Link>

      <div className="rounded-2xl border border-[#EFEAEB] bg-white p-6">
        <div className="mb-4 flex flex-wrap gap-2">
          {tabBtn("info", "Informasi Pribadi", User)}
          {tabBtn("password", "Ubah Password", KeyRound)}
        </div>

        <div className="h-px bg-[#EFEAEB]" />

        {tab === "info" && (
          <form onSubmit={submitInfo} className="mt-5 space-y-4">
            {loadingInfo ? (
              <div className="space-y-3">
                <div className="h-10 animate-pulse rounded-xl bg-[#F3F4F6]" />
                <div className="h-10 animate-pulse rounded-xl bg-[#F3F4F6]" />
                <div className="h-10 animate-pulse rounded-xl bg-[#F3F4F6]" />
              </div>
            ) : (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6B6468]">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    value={info.full_name}
                    onChange={(e) =>
                      setInfo((f) => ({ ...f, full_name: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#EFEAEB] bg-white px-3.5 py-2.5 text-sm text-[#1F1A1C] outline-none transition focus:border-[#F191AC] focus:ring-4 focus:ring-[#F191AC]/15"
                    placeholder="Nama lengkap"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6B6468]">
                    Email
                  </label>
                  <input
                    type="email"
                    value={info.email}
                    onChange={(e) =>
                      setInfo((f) => ({ ...f, email: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#EFEAEB] bg-white px-3.5 py-2.5 text-sm text-[#1F1A1C] outline-none transition focus:border-[#F191AC] focus:ring-4 focus:ring-[#F191AC]/15"
                    placeholder="nama@email.com"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#6B6468]">
                    Nomor Telepon
                  </label>
                  <input
                    type="tel"
                    value={info.phone}
                    onChange={(e) =>
                      setInfo((f) => ({ ...f, phone: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#EFEAEB] bg-white px-3.5 py-2.5 text-sm text-[#1F1A1C] outline-none transition focus:border-[#F191AC] focus:ring-4 focus:ring-[#F191AC]/15"
                    placeholder="08xxxxxxxxxx"
                  />
                </div>

                {errorInfo && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-600">
                    {errorInfo}
                  </p>
                )}
                {messageInfo && (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-700">
                    {messageInfo}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingInfo}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C2607A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#A94F68] disabled:opacity-60"
                >
                  <Save size={16} />
                  {savingInfo ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </>
            )}
          </form>
        )}

        {tab === "password" && (
          <form onSubmit={submitPwd} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#6B6468]">
                Password Lama
              </label>
              <input
                type="password"
                value={pwd.old_password}
                onChange={(e) =>
                  setPwd((f) => ({ ...f, old_password: e.target.value }))
                }
                className="w-full rounded-xl border border-[#EFEAEB] bg-white px-3.5 py-2.5 text-sm text-[#1F1A1C] outline-none transition focus:border-[#F191AC] focus:ring-4 focus:ring-[#F191AC]/15"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#6B6468]">
                Password Baru
              </label>
              <input
                type="password"
                value={pwd.new_password}
                onChange={(e) =>
                  setPwd((f) => ({ ...f, new_password: e.target.value }))
                }
                className="w-full rounded-xl border border-[#EFEAEB] bg-white px-3.5 py-2.5 text-sm text-[#1F1A1C] outline-none transition focus:border-[#F191AC] focus:ring-4 focus:ring-[#F191AC]/15"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#6B6468]">
                Konfirmasi Password Baru
              </label>
              <input
                type="password"
                value={pwd.confirm_password}
                onChange={(e) =>
                  setPwd((f) => ({ ...f, confirm_password: e.target.value }))
                }
                className="w-full rounded-xl border border-[#EFEAEB] bg-white px-3.5 py-2.5 text-sm text-[#1F1A1C] outline-none transition focus:border-[#F191AC] focus:ring-4 focus:ring-[#F191AC]/15"
                required
              />
            </div>

            {errorPwd && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-600">
                {errorPwd}
              </p>
            )}
            {messagePwd && (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-700">
                {messagePwd}
              </p>
            )}

            <button
              type="submit"
              disabled={savingPwd}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C2607A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#A94F68] disabled:opacity-60"
            >
              <KeyRound size={16} />
              {savingPwd ? "Menyimpan..." : "Simpan Password Baru"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ProfileEditPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-[#8C8388]">Memuat halaman...</div>
      }
    >
      <ProfileEditContent />
    </Suspense>
  );
}