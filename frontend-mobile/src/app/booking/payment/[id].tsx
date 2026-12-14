// src/app/booking/payment/[id].tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Linking,
  Platform,
} from "react-native";
import { WebView } from "react-native-webview";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../../../constants/booking-colors";
import { useCountdown, formatCountdown } from "../../../hooks/use-countdown";
import { notify } from "../../../lib/notify";
import {
  getOrder,
  cancelOrder,
  parseExpiredAt,
  type Order,
} from "../../../lib/orderService";
import { createPayment } from "../../../lib/paymentService";

const POLL_INTERVAL_MS = 3000;
const IS_WEB = Platform.OS === "web";

export default function PaymentScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = Number(Array.isArray(id) ? id[0] : id);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [order, setOrder] = useState<Order | null>(null);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const doneRef = useRef(false);

  // Return true kalau status sudah final dan layar sudah dipindah
  const routeByStatus = (status: string) => {
    if (doneRef.current) return true;
    if (status === "paid") {
      doneRef.current = true;
      router.replace(`/booking/confirmed/${orderId}` as Href);
      return true;
    }
    if (status !== "pending") {
      doneRef.current = true;
      router.replace(`/booking/not-confirmed/${orderId}` as Href);
      return true;
    }
    return false;
  };

  // Ambil order, lalu buat/ambil payment Midtrans
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const o = await getOrder(orderId);
        if (cancelled || routeByStatus(o.status)) return;
        setOrder(o);

        const session = await createPayment(orderId);
        if (cancelled) return;
        if (session.freeOrder) {
          doneRef.current = true;
          router.replace(`/booking/confirmed/${orderId}` as Href);
          return;
        }
        if (!session.redirectUrl) {
          throw new Error("Link pembayaran tidak tersedia");
        }
        setPaymentUrl(session.redirectUrl);
      } catch (e: any) {
        if (!cancelled) setError(e.message ?? "Gagal memuat pembayaran");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  // Polling status order (diubah backend lewat webhook Midtrans)
  useEffect(() => {
    if (!order) return;
    const timer = setInterval(async () => {
      try {
        const o = await getOrder(orderId);
        routeByStatus(o.status);
      } catch {
        // abaikan error jaringan sesaat
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [order?.id]);

  // Hitung mundur dari expired_at server
  const target = useMemo(
    () => parseExpiredAt(order?.expired_at ?? null),
    [order]
  );
  const secondsLeft = useCountdown(target);

  useEffect(() => {
    if (secondsLeft === 0 && !doneRef.current) {
      doneRef.current = true;
      cancelOrder(orderId)
        .catch(() => {})
        .finally(() => router.replace(`/booking/not-confirmed/${orderId}` as Href));
    }
  }, [secondsLeft]);

  const handleManualCheck = async () => {
    setChecking(true);
    try {
      const o = await getOrder(orderId);
      if (!routeByStatus(o.status)) {
        notify(
          "Belum terdeteksi",
          "Pembayaran belum kami terima. Jika sudah membayar, tunggu beberapa detik lalu coba lagi."
        );
      }
    } catch (e: any) {
      notify("Gagal", e.message ?? "Tidak dapat memeriksa status");
    } finally {
      setChecking(false);
    }
  };

  const openPaymentPage = () => {
    if (paymentUrl) Linking.openURL(paymentUrl).catch(() => {});
  };

  if (error) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={styles.linkText}>Kembali</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isExpiring = secondsLeft !== null && secondsLeft < 60;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Platform.OS === "ios" ? 54 : 42 }]}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={20} color={COLORS.textMain} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pembayaran</Text>
        <View style={{ width: 38 }} />
      </View>

      {secondsLeft !== null && (
        <View style={[styles.timerBar, isExpiring && styles.timerBarWarning]}>
          <Ionicons name="time-outline" size={15} color={COLORS.primaryDark} />
          <Text style={styles.timerText}>
            Batas waktu{" "}
            <Text style={styles.timerHighlight}>{formatCountdown(secondsLeft)}</Text>
          </Text>
        </View>
      )}

      <View style={styles.webWrap}>
        {!paymentUrl ? (
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Menyiapkan pembayaran...</Text>
          </View>
        ) : IS_WEB ? (
          // react-native-webview tidak mendukung web: buka Midtrans di tab baru
          <View style={[StyleSheet.absoluteFill, styles.center, { padding: 28 }]}>
            <Ionicons name="card-outline" size={56} color={COLORS.primaryDark} />
            <Text style={styles.webTitle}>Lanjutkan di Halaman Pembayaran</Text>
            <Text style={styles.webDesc}>
              Halaman pembayaran Midtrans akan terbuka di tab baru. Setelah
              membayar, kembali ke sini, status akan diperbarui otomatis.
            </Text>
            <TouchableOpacity
              style={styles.openBtn}
              activeOpacity={0.85}
              onPress={openPaymentPage}
            >
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryDark]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.openBtnGradient}
              >
                <Text style={styles.openBtnText}>Buka Halaman Pembayaran</Text>
                <Ionicons name="open-outline" size={18} color={COLORS.white} />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        ) : (
          <WebView
            source={{ uri: paymentUrl }}
            startInLoadingState
            javaScriptEnabled
            domStorageEnabled
            renderLoading={() => (
              <View style={[StyleSheet.absoluteFill, styles.center]}>
                <ActivityIndicator size="large" color={COLORS.primary} />
              </View>
            )}
            onShouldStartLoadWithRequest={(req) => {
              // Deep link e-wallet (gopay://, shopeeapp://, dll) dibuka di luar WebView
              if (!req.url.startsWith("http")) {
                Linking.openURL(req.url).catch(() => {});
                return false;
              }
              return true;
            }}
          />
        )}
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
        <TouchableOpacity
          style={styles.checkBtn}
          activeOpacity={0.85}
          disabled={checking}
          onPress={handleManualCheck}
        >
          {checking ? (
            <ActivityIndicator color={COLORS.primaryDark} />
          ) : (
            <Text style={styles.checkBtnText}>Saya Sudah Bayar, Cek Status</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  center: { alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.cardBg,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  headerTitle: { fontSize: 16, fontWeight: "700", color: COLORS.textMain },
  timerBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: COLORS.inputBg,
    paddingVertical: 10,
  },
  timerBarWarning: { backgroundColor: COLORS.warningBg },
  timerText: { fontSize: 12, fontWeight: "600", color: COLORS.textMuted },
  timerHighlight: { fontWeight: "800", color: COLORS.primaryDark },
  webWrap: { flex: 1, backgroundColor: COLORS.white },
  loadingText: { marginTop: 12, color: COLORS.textMuted, fontSize: 13 },
  webTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.textMain,
    marginTop: 16,
    textAlign: "center",
  },
  webDesc: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 20,
  },
  openBtn: { borderRadius: 16, overflow: "hidden" },
  openBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  openBtnText: { color: COLORS.white, fontSize: 14, fontWeight: "700" },
  errorText: { color: COLORS.textMain, fontSize: 14 },
  linkText: { color: COLORS.primaryDark, fontWeight: "700" },
  footer: {
    backgroundColor: COLORS.cardBg,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  checkBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.cardBg,
  },
  checkBtnText: { color: COLORS.primaryDark, fontWeight: "700", fontSize: 14 },
});