// src/app/user/payment/[id].tsx
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
  ActivityIndicator,
  Linking,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, useNavigation, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  getOrderSummary,
  cancelOrder,
  type OrderSummary,
} from "../../lib/orderService";
import { createPayment } from "../../lib/paymentService";

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  primaryLight: "#F4BBC9",
  bg: "#F8F9FA",
  cardBg: "#FFFFFF",
  textMain: "#1F1A1C",
  textMuted: "#8C8388",
  border: "#EFEAEB",
  white: "#FFFFFF",
  error: "#DC2626",
  success: "#16A34A",
};

function rupiah(n: any): string {
  const num = Number(n);
  if (Number.isNaN(num)) return "Rp0";
  return "Rp" + num.toLocaleString("id-ID");
}

function formatEventDate(dateStr?: string | null, time?: string | null) {
  if (!dateStr) return "Tanggal segera diumumkan";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const datePart = d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return time ? `${datePart} • ${String(time).slice(0, 5)}` : datePart;
}

function parseExpiredAt(value?: string | null): number | null {
  if (!value) return null;
  let str = String(value).trim();
  if (!str.includes("T") && str.includes(" ")) str = str.replace(" ", "T");
  str = str.replace(/(\.\d{3})\d+/, "$1");
  const hasTz = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(str);
  if (!hasTz) str = str + "Z";
  const t = new Date(str).getTime();
  return Number.isNaN(t) ? null : t;
}

function formatCountdown(totalSeconds: number | null) {
  if (totalSeconds == null || totalSeconds < 0) return "00:00";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export default function UserPaymentScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = Number(Array.isArray(id) ? id[0] : id);
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [redirectUrl, setRedirectUrl] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);

  const cancelledRef = useRef(false);
  const checkScale = useRef(new Animated.Value(0)).current;
  const retryCountRef = useRef(0);

  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else router.replace("/(tabs)" as Href);
  };

  // Load order + create payment session
  useEffect(() => {
    let active = true;

    async function tryCreatePayment() {
      try {
        const session = await createPayment(orderId);
        if (!active) return;

        if (session.freeOrder) {
          const fresh = await getOrderSummary(orderId);
          if (active) setSummary(fresh);
          return;
        }

        if (session.pending) {
          setMessage(
            session.message ||
              "Sesi pembayaran sedang direkonsiliasi. Mohon tunggu..."
          );
          return;
        }

        const url = session.redirectUrl || "";
        if (!url) {
          setMessage("Link pembayaran belum tersedia. Mencoba lagi...");
          return;
        }

        setRedirectUrl(url);
        setMessage("");
      } catch (e: any) {
        if (active) setMessage(e?.message || "Gagal membuat sesi pembayaran");
      }
    }

    async function load() {
      try {
        const data = await getOrderSummary(orderId);
        if (!active) return;
        setSummary(data);

        if (data.order.status === "pending") {
          await tryCreatePayment();
        }
      } catch (e: any) {
        if (active) setError(e?.message || "Gagal memuat pembayaran");
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [orderId]);

  // Polling status order + coba createPayment lagi kalau redirectUrl belum ada
  useEffect(() => {
    if (!summary || summary.order.status !== "pending") return undefined;

    const timer = setInterval(async () => {
      try {
        const fresh = await getOrderSummary(orderId);
        if (fresh.order.status !== "pending") {
          setSummary(fresh);
          return;
        }

        if (!redirectUrl && retryCountRef.current < 10) {
          retryCountRef.current += 1;
          try {
            const session = await createPayment(orderId);
            if (session.redirectUrl) {
              setRedirectUrl(session.redirectUrl);
              setMessage("");
            } else if (session.pending) {
              setMessage(
                session.message ||
                  "Sesi pembayaran sedang direkonsiliasi. Mohon tunggu..."
              );
            }
          } catch {
            // diam
          }
        }
      } catch {
        // diam
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [orderId, summary?.order.status, redirectUrl]);

  // Countdown
  const expiredAt = parseExpiredAt((summary?.order as any)?.expired_at);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = expiredAt
    ? Math.max(0, Math.floor((expiredAt - now) / 1000))
    : null;

  // Auto-cancel kalau waktu habis
  useEffect(() => {
    if (seconds !== 0) return;
    if (cancelledRef.current) return;
    if (summary?.order.status !== "pending") return;
    cancelledRef.current = true;
    cancelOrder(orderId)
      .catch(() => {})
      .finally(() => {
        getOrderSummary(orderId)
          .then(setSummary)
          .catch(() => {});
      });
  }, [seconds, orderId, summary?.order.status]);

  // Animasi check
  useEffect(() => {
    if (summary?.order.status === "paid") {
      Animated.spring(checkScale, {
        toValue: 1,
        useNativeDriver: true,
        friction: 4,
        delay: 100,
      }).start();
    }
  }, [summary?.order.status]);

  const handleCheck = async () => {
    setChecking(true);
    setMessage("");
    try {
      const fresh = await getOrderSummary(orderId);
      setSummary(fresh);
      if (fresh.order.status === "pending") {
        setMessage("Pembayaran belum kami terima. Coba lagi sebentar.");
      }
    } catch (e: any) {
      setMessage(e?.message || "Tidak dapat memeriksa status");
    } finally {
      setChecking(false);
    }
  };

  const handleOpenPayment = () => {
    if (redirectUrl) {
      Linking.openURL(redirectUrl).catch(() => {
        setMessage("Gagal membuka halaman pembayaran.");
      });
    }
  };

  // Loading
  if (!summary && !error) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  // Error
  if (error) {
    return (
      <View style={[styles.screen, styles.center]}>
        <TouchableOpacity
          style={[styles.backBtn, { top: (Platform.OS === "ios" ? insets.top : 24) }]}
          onPress={handleBack}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.textMain} />
        </TouchableOpacity>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity
          onPress={() => router.replace("/(tabs)" as Href)}
          style={{ marginTop: 16 }}
        >
          <Text style={styles.linkText}>Ke Beranda</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!summary) return null;

  const { order, event } = summary;
  const status = order.status;

  // ===== PAID =====
  if (status === "paid" || status === "success") {
    return (
      <View style={styles.screen}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 140 }}
        >
          <View
            style={[
              styles.heroArea,
              { paddingTop: Platform.OS === "ios" ? 54 : 42 },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.backBtn,
                { top: Platform.OS === "ios" ? 54 : 30, left: 16 },
              ]}
              onPress={handleBack}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.textMain} />
            </TouchableOpacity>

            <Animated.View
              style={[
                styles.checkCircle,
                { transform: [{ scale: checkScale }] },
              ]}
            >
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryDark]}
                style={styles.checkCircleGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="checkmark" size={38} color={COLORS.white} />
              </LinearGradient>
            </Animated.View>

            <Text style={styles.title}>Pembayaran Berhasil</Text>
            <Text style={styles.subtitle}>
              Tiket kamu sudah diterbitkan dan bisa dilihat di menu Tiket Saya.
            </Text>
          </View>

          <View style={styles.content}>
            {event && (
              <View style={styles.eventCard}>
                <LinearGradient
                  colors={[COLORS.primary, COLORS.primaryDark]}
                  style={styles.eventThumb}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons name="ticket" size={24} color={COLORS.white} />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.eventTitle}>{event.title}</Text>
                  <Text style={styles.eventDate}>
                    {formatEventDate(event.event_date, event.start_time)}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.detailsCard}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>No. Pesanan</Text>
                <Text style={styles.detailValue}>{order.order_number}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabelStrong}>Total Bayar</Text>
                <Text style={styles.detailValueStrong}>
                  {rupiah(order.total)}
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom + 12, 20) },
          ]}
        >
          <TouchableOpacity
            style={styles.secondaryBtn}
            activeOpacity={0.8}
            onPress={() => router.replace("/(tabs)" as Href)}
          >
            <Text style={styles.secondaryBtnText}>Ke Beranda</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.85}
            onPress={() => router.replace("/(tabs)/my-tickets" as Href)}
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtnGradient}
            >
              <Text style={styles.primaryBtnText}>Lihat Tiket</Text>
              <Ionicons name="ticket-outline" size={18} color={COLORS.white} />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ===== CANCELLED / EXPIRED / FAILED =====
  if (
    status === "cancelled" ||
    status === "canceled" ||
    status === "expired" ||
    status === "failed"
  ) {
    const reason =
      status === "expired"
        ? "Batas waktu pembayaran sudah habis"
        : status === "cancelled" || status === "canceled"
        ? "Pesanan ini dibatalkan"
        : "Pembayaran tidak berhasil";

    return (
      <View style={styles.screen}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 140 }}
        >
          <View
            style={[
              styles.heroArea,
              { paddingTop: Platform.OS === "ios" ? 54 : 42 },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.backBtn,
                { top: Platform.OS === "ios" ? 54 : 30, left: 16 },
              ]}
              onPress={handleBack}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.textMain} />
            </TouchableOpacity>

            <View style={styles.iconCircleError}>
              <Ionicons name="close" size={42} color={COLORS.white} />
            </View>
            <Text style={styles.title}>Pembayaran Tidak Berhasil</Text>
            <Text style={styles.subtitle}>
              {reason}. Pesanan tidak bisa dilanjutkan, tapi kamu bisa memesan
              ulang selama tiket masih tersedia.
            </Text>
          </View>

          <View style={styles.content}>
            {event && (
              <View style={styles.eventCard}>
                <LinearGradient
                  colors={[COLORS.primary, COLORS.primaryDark]}
                  style={styles.eventThumb}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons
                    name="ticket-outline"
                    size={24}
                    color={COLORS.white}
                  />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.eventTitle}>{event.title}</Text>
                  <Text style={styles.eventDate}>
                    {formatEventDate(event.event_date, event.start_time)}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.detailsCard}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>No. Pesanan</Text>
                <Text style={styles.detailValue}>{order.order_number}</Text>
              </View>
              <View style={styles.divider} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabelStrong}>Total Tagihan</Text>
                <Text
                  style={[styles.detailValueStrong, { color: COLORS.error }]}
                >
                  {rupiah(order.total)}
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom + 12, 20) },
          ]}
        >
          <TouchableOpacity
            style={styles.secondaryBtn}
            activeOpacity={0.8}
            onPress={() => router.replace("/(tabs)" as Href)}
          >
            <Text style={styles.secondaryBtnText}>Ke Beranda</Text>
          </TouchableOpacity>
          {event && (
            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              onPress={() =>
                router.replace(`/events/${event.id}/booking` as Href)
              }
            >
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryDark]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryBtnGradient}
              >
                <Text style={styles.primaryBtnText}>Pesan Ulang</Text>
                <Ionicons name="refresh" size={18} color={COLORS.white} />
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  // ===== PENDING =====
  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: Platform.OS === "ios" ? 54 : 42,
          paddingBottom: 140,
        }}
      >
        {/* Tombol Back di atas */}
        <TouchableOpacity
          style={styles.backBtnRow}
          onPress={handleBack}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={18} color={COLORS.textMuted} />
          <Text style={styles.backText}>Kembali</Text>
        </TouchableOpacity>

        <View style={styles.payCard}>
          <Text style={styles.payTitle}>Pembayaran</Text>
          <Text style={styles.paySub}>
            Order {order.order_number} • Total{" "}
            <Text style={{ color: COLORS.primaryDark, fontWeight: "800" }}>
              {rupiah(order.total)}
            </Text>
          </Text>

          {seconds !== null && (
            <Text style={styles.payCountdown}>
              Batas waktu{" "}
              <Text style={{ fontWeight: "800" }}>
                {formatCountdown(seconds)}
              </Text>
            </Text>
          )}

          <Text style={styles.payNote}>
            {redirectUrl
              ? "Halaman Midtrans terbuka di tab baru. Setelah membayar, kembali ke sini."
              : "Sedang menyiapkan sesi pembayaran ke Midtrans..."}
          </Text>

          <TouchableOpacity
            disabled={!redirectUrl}
            onPress={handleOpenPayment}
            style={[
              styles.primaryBtnFull,
              !redirectUrl && { opacity: 0.6 },
            ]}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.primaryBtnGradientFull}
            >
              <Text style={styles.primaryBtnText}>
                {redirectUrl
                  ? "Buka Halaman Pembayaran"
                  : "Menyiapkan pembayaran..."}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleCheck}
            disabled={checking}
            style={styles.secondaryBtnFull}
            activeOpacity={0.8}
          >
            <Ionicons
              name="refresh"
              size={16}
              color={COLORS.primaryDark}
              style={{ marginRight: 8 }}
            />
            <Text style={styles.secondaryBtnText}>
              {checking ? "Memeriksa..." : "Saya Sudah Bayar, Cek Status"}
            </Text>
          </TouchableOpacity>

          {message ? <Text style={styles.payMessage}>{message}</Text> : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  center: { alignItems: "center", justifyContent: "center" },

  // Back button (floating)
  backBtn: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  backBtnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginBottom: 14,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  backText: { fontSize: 13, fontWeight: "600", color: COLORS.textMuted },

  heroArea: { alignItems: "center", paddingHorizontal: 28, paddingBottom: 20 },
  checkCircle: { marginTop: 24, marginBottom: 16 },
  checkCircleGradient: {
    width: 76,
    height: 76,
    borderRadius: 38,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
  },
  iconCircleError: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.error,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 16,
    elevation: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 310,
  },

  content: { paddingHorizontal: 20, paddingTop: 12 },
  eventCard: {
    flexDirection: "row",
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 14,
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  eventThumb: {
    width: 52,
    height: 64,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  eventTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 4,
  },
  eventDate: { fontSize: 12, color: COLORS.textMuted, fontWeight: "500" },

  detailsCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 2,
  },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 10 },
  detailLabel: { fontSize: 13, color: COLORS.textMuted, fontWeight: "500" },
  detailValue: { fontSize: 13, color: COLORS.textMain, fontWeight: "700" },
  detailLabelStrong: { fontSize: 14, color: COLORS.textMain, fontWeight: "700" },
  detailValueStrong: {
    fontSize: 16,
    color: COLORS.primaryDark,
    fontWeight: "800",
  },

  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: COLORS.cardBg,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 12,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.cardBg,
  },
  secondaryBtnText: {
    color: COLORS.primaryDark,
    fontWeight: "700",
    fontSize: 14,
  },
  primaryBtn: { flex: 1.3, borderRadius: 16, overflow: "hidden" },
  primaryBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  primaryBtnText: { color: COLORS.white, fontSize: 14, fontWeight: "700" },

  payCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    alignItems: "center",
  },
  payTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 6,
  },
  paySub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    marginBottom: 10,
  },
  payCountdown: { fontSize: 13, color: COLORS.primaryDark, marginBottom: 10 },
  payNote: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 18,
  },
  primaryBtnFull: {
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 10,
  },
  primaryBtnGradientFull: {
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnFull: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    paddingVertical: 14,
    backgroundColor: COLORS.cardBg,
  },
  payMessage: {
    marginTop: 12,
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: "center",
  },

  errorText: { color: COLORS.textMain, fontSize: 14 },
  linkText: { color: COLORS.primaryDark, fontWeight: "700" },
});