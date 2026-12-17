// src/app/booking/not-confirmed/[id].tsx
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useLocalSearchParams, useNavigation, useRouter, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../../../constants/booking-colors";
import { formatRupiah, formatEventDate } from "../../../lib/format";
import { getOrderSummary, type OrderSummary } from "../../../lib/orderService";

const REASONS: Record<string, string> = {
  expired: "Batas waktu pembayaran sudah habis",
  cancelled: "Pesanan ini dibatalkan",
};

export default function BookingNotConfirmedScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = Number(Array.isArray(id) ? id[0] : id);
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const iconScale = useRef(new Animated.Value(0)).current;
  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else router.replace(`/orders/${orderId}` as Href);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getOrderSummary(orderId);
        if (cancelled) return;

        if (data.order.status === "pending") {
          router.replace(`/booking/payment/${orderId}` as Href);
        } else if (data.order.status === "paid") {
          router.replace(`/booking/confirmed/${orderId}` as Href);
        } else {
          setSummary(data);
        }
      } catch (e: any) {
        if (!cancelled) setError(e.message ?? "Gagal memuat pesanan");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  useEffect(() => {
    if (!summary) return;
    Animated.spring(iconScale, {
      toValue: 1,
      useNativeDriver: true,
      friction: 4,
      delay: 150,
    }).start();
  }, [summary]);

  if (error) {
    return (
      <View style={[styles.screen, styles.center]}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <Ionicons name="arrow-back" size={17} color={COLORS.textMain} />
          <Text style={styles.backButtonText}>Detail Pesanan</Text>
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

  if (!summary) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const { order, event } = summary;
  const reason = REASONS[order.status] ?? "Pembayaran tidak berhasil";
  const subtitle = order.late_settlement
    ? "Midtrans mengonfirmasi pembayaran setelah pesanan berakhir dan kuota dilepas. Pesanan tidak diaktifkan otomatis. Hubungi dukungan untuk rekonsiliasi atau pengajuan refund."
    : `${reason}. Pesanan ini tidak bisa dilanjutkan, tapi kamu bisa memesan ulang selama tiket masih tersedia.`;

  const handleReorder = () => {
    if (event) {
      router.replace(`/booking/${event.id}` as Href);
    } else {
      router.replace("/(tabs)" as Href);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 140 }}
      >
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <Ionicons name="arrow-back" size={17} color={COLORS.textMain} />
          <Text style={styles.backButtonText}>Detail Pesanan</Text>
        </TouchableOpacity>
        <View style={[styles.heroArea, { paddingTop: Platform.OS === "ios" ? 54 : 42 }]}>
          <Animated.View
            style={[styles.iconCircle, { transform: [{ scale: iconScale }] }]}
          >
            <Ionicons name="close" size={42} color={COLORS.white} />
          </Animated.View>

          <Text style={styles.title}>
            {order.late_settlement
              ? "Pembayaran Perlu Rekonsiliasi"
              : "Pesanan Tidak Berhasil"}
          </Text>
          <Text style={styles.subtitle}>
            {subtitle}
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
                <Ionicons name="ticket-outline" size={24} color={COLORS.white} />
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
              <Text style={styles.detailValueStrong}>{formatRupiah(order.total)}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
        <TouchableOpacity
          style={styles.secondaryBtn}
          activeOpacity={0.8}
          onPress={() => router.replace("/(tabs)" as Href)}
        >
          <Text style={styles.secondaryBtnText}>Ke Beranda</Text>
        </TouchableOpacity>

        {!order.late_settlement && (
          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.85}
            onPress={handleReorder}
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  center: { alignItems: "center", justifyContent: "center" },
  heroArea: { alignItems: "center", paddingHorizontal: 28, paddingBottom: 20 },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginHorizontal: 20,
    marginTop: Platform.OS === "ios" ? 54 : 30,
    marginBottom: 8,
  },
  backButtonText: { color: COLORS.textMain, fontSize: 13, fontWeight: "700" },
  iconCircle: {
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
    color: "#111111",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textMain,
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
  eventTitle: { fontSize: 15, fontWeight: "800", color: COLORS.textMain, marginBottom: 4 },
  eventDate: { fontSize: 12, color: "#111111", fontWeight: "500" },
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
  detailLabel: { fontSize: 13, color: "#111111", fontWeight: "500" },
  detailValue: { fontSize: 13, color: COLORS.textMain, fontWeight: "700" },
  detailLabelStrong: { fontSize: 14, color: COLORS.textMain, fontWeight: "700" },
  detailValueStrong: { fontSize: 16, color: COLORS.error, fontWeight: "800" },
  errorText: { color: COLORS.textMain, fontSize: 14 },
  linkText: { color: COLORS.primaryDark, fontWeight: "700" },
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
  secondaryBtnText: { color: COLORS.primaryDark, fontWeight: "700", fontSize: 14 },
  primaryBtn: { flex: 1.3, borderRadius: 16, overflow: "hidden" },
  primaryBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  primaryBtnText: { color: COLORS.white, fontSize: 14, fontWeight: "700" },
});