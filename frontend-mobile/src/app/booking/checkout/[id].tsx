// src/app/booking/checkout/[id].tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
  Platform,
  TextInput,
} from "react-native";
import { useLocalSearchParams, useNavigation, useRouter, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../../../constants/booking-colors";
import { formatRupiah, formatEventDate } from "../../../lib/format";
import { useCountdown, formatCountdown } from "../../../hooks/use-countdown";
import {
  getOrderSummary,
  cancelOrder,
  applyOrderVoucher,
  removeOrderVoucher,
  parseExpiredAt,
  type OrderSummary,
} from "../../../lib/orderService";

export default function CheckoutScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = Number(Array.isArray(id) ? id[0] : id);
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherMessage, setVoucherMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [voucherLoading, setVoucherLoading] = useState(false);
  const expiredHandled = useRef(false);
  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else if (summary?.event?.id) {
      router.replace(`/events/${summary.event.id}/booking` as Href);
    } else {
      router.replace("/orders" as Href);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getOrderSummary(orderId);
        if (cancelled) return;

        if (data.order.status === "paid") {
          router.replace(`/booking/confirmed/${orderId}` as Href);
        } else if (data.order.status !== "pending") {
          router.replace(`/booking/not-confirmed/${orderId}` as Href);
        } else {
          setSummary(data);
          setVoucherInput("");
        }
      } catch (e: any) {
        if (!cancelled) setError(e.message ?? "Gagal memuat pesanan");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const target = useMemo(
    () => parseExpiredAt(summary?.order.expired_at ?? null),
    [summary]
  );
  const secondsLeft = useCountdown(target);

  const handleApplyVoucher = async () => {
    if (!voucherInput.trim() || voucherLoading) return;

    setVoucherLoading(true);
    setVoucherMessage(null);
    try {
      const voucher = await applyOrderVoucher(orderId, voucherInput.trim());
      setSummary((current) =>
        current
          ? {
              ...current,
              order: { ...current.order, ...voucher },
            }
          : current
      );
      setVoucherInput("");
      setVoucherMessage({
        type: "success",
        text: `Voucher ${voucherInput.trim()} berhasil digunakan.`,
      });
    } catch (e: any) {
      setVoucherMessage({
        type: "error",
        text:
          e.message === "Network request failed"
            ? "Tidak dapat menghubungi server. Periksa koneksi internet."
            : e.message ?? "Voucher tidak dapat digunakan. Silakan coba lagi.",
      });
    } finally {
      setVoucherLoading(false);
    }
  };

  const handleRemoveVoucher = async (code?: string) => {
    if (voucherLoading) return;

    setVoucherLoading(true);
    setVoucherMessage(null);
    try {
      const updatedOrder = await removeOrderVoucher(orderId, code);
      setSummary((current) =>
        current
          ? {
              ...current,
              order: { ...current.order, ...updatedOrder },
            }
          : current
      );
      setVoucherInput("");
      setVoucherMessage({
        type: "success",
        text: code ? `Voucher ${code} berhasil dihapus.` : "Semua voucher berhasil dihapus.",
      });
    } catch (e: any) {
      setVoucherMessage({
        type: "error",
        text:
          e.message === "Network request failed"
            ? "Tidak dapat menghubungi server. Periksa koneksi internet."
            : e.message ?? "Voucher tidak dapat dihapus. Silakan coba lagi.",
      });
    } finally {
      setVoucherLoading(false);
    }
  };

  useEffect(() => {
    if (secondsLeft === 0 && !expiredHandled.current) {
      expiredHandled.current = true;
      cancelOrder(orderId)
        .catch(() => {})
        .finally(() => router.replace(`/booking/not-confirmed/${orderId}` as Href));
    }
  }, [secondsLeft]);

  if (error) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity onPress={handleBack} style={{ marginTop: 16 }}>
          <Text style={styles.linkText}>Kembali</Text>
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

  const { order, event, lines } = summary;
  const isExpiring = secondsLeft !== null && secondsLeft < 60;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Platform.OS === "ios" ? 54 : 42 }]}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleBack}>
          <Ionicons name="chevron-back" size={20} color={COLORS.textMain} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Checkout</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 150 }}
      >
        <View style={styles.content}>
          {/* Timer */}
          {secondsLeft !== null && (
            <View style={[styles.timerBadge, isExpiring && styles.timerBadgeWarning]}>
              <Ionicons name="time-outline" size={15} color={COLORS.primaryDark} />
              <Text style={styles.timerText}>
                Selesaikan pembayaran dalam{" "}
                <Text style={styles.timerHighlight}>{formatCountdown(secondsLeft)}</Text>
              </Text>
            </View>
          )}

          {/* Event */}
          {event && (
            <View style={styles.card}>
              {event.poster && (
                <Image source={{ uri: event.poster }} style={styles.poster} />
              )}
              <Text style={styles.eventTitle}>{event.title}</Text>
              <View style={styles.metaRow}>
                <Ionicons name="calendar-outline" size={14} color={COLORS.primaryDark} />
                <Text style={styles.metaText}>
                  {formatEventDate(event.event_date, event.start_time)}
                </Text>
              </View>
            </View>
          )}

          {/* Rincian harga */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Rincian Harga</Text>

            {lines.map(({ item, categoryName }) => (
              <View key={item.id} style={styles.priceRow}>
                <Text style={styles.priceLabel}>
                  {categoryName} ({item.qty}x)
                </Text>
                <Text style={styles.priceVal}>{formatRupiah(item.subtotal)}</Text>
              </View>
            ))}

            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Subtotal Tiket</Text>
              <Text style={styles.priceVal}>{formatRupiah(order.subtotal)}</Text>
            </View>

            {order.vouchers?.length ? order.vouchers.map((voucher) => (
              <View key={voucher.voucher_code} style={styles.priceRow}>
                <Text style={styles.priceLabel}>
                  Diskon {voucher.voucher_code}
                </Text>
                <Text style={styles.priceVal}>
                  - {formatRupiah(voucher.discount_amount)}
                </Text>
              </View>
            )) : order.discount_amount > 0 ? (
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>Diskon Voucher</Text>
                <Text style={styles.priceVal}>
                  - {formatRupiah(order.discount_amount)}
                </Text>
              </View>
            ) : null}

            <View style={styles.divider} />

            <View style={styles.priceRow}>
              <Text style={styles.totalLabel}>Total Pembayaran</Text>
              <Text style={styles.totalVal}>{formatRupiah(order.total)}</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Punya Kode Voucher?</Text>
            {(order.vouchers ?? []).map((voucher) => (
              <View key={voucher.voucher_code} style={styles.appliedVoucher}>
                <View style={styles.appliedVoucherText}>
                  <Ionicons name="checkmark-circle" size={18} color={COLORS.primaryDark} />
                  <Text style={styles.appliedVoucherCode}>{voucher.voucher_code}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => handleRemoveVoucher(voucher.voucher_code)}
                  disabled={voucherLoading}
                  style={styles.removeVoucherBtn}
                >
                  {voucherLoading ? (
                    <ActivityIndicator size="small" color={COLORS.primaryDark} />
                  ) : (
                    <Text style={styles.removeVoucherText}>Hapus Voucher</Text>
                  )}
                </TouchableOpacity>
              </View>
            ))}
            {(order.vouchers?.length ?? 0) > 1 && (
              <TouchableOpacity
                onPress={() => handleRemoveVoucher()}
                disabled={voucherLoading}
                style={styles.removeVoucherBtn}
              >
                <Text style={styles.removeVoucherText}>Hapus semua voucher</Text>
              </TouchableOpacity>
            )}
            <View style={styles.voucherInputRow}>
              <TextInput
                value={voucherInput}
                onChangeText={setVoucherInput}
                placeholder="Masukkan kode voucher"
                placeholderTextColor="#111111"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!voucherLoading}
                style={styles.voucherInput}
              />
              <TouchableOpacity
                onPress={handleApplyVoucher}
                disabled={voucherLoading || !voucherInput.trim()}
                style={[
                  styles.applyVoucherBtn,
                  (voucherLoading || !voucherInput.trim()) && styles.disabledVoucherBtn,
                ]}
              >
                {voucherLoading ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.applyVoucherText}>Gunakan</Text>
                )}
              </TouchableOpacity>
            </View>
            {voucherMessage && (
              <Text
                style={[
                  styles.voucherMessage,
                  voucherMessage.type === "error" && styles.voucherError,
                ]}
              >
                {voucherMessage.text}
              </Text>
            )}
          </View>

          <Text style={styles.orderNumber}>No. Pesanan {order.order_number}</Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
        <TouchableOpacity
          style={[styles.payBtn, voucherLoading && styles.disabledVoucherBtn]}
          activeOpacity={0.88}
          disabled={voucherLoading}
          onPress={() => router.push(`/booking/payment/${orderId}` as Href)}
        >
          <LinearGradient
            colors={[COLORS.primaryDark, COLORS.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.payGradient}
          >
            <Text style={styles.payBtnText}>Bayar Sekarang</Text>
          </LinearGradient>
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
  headerTitle: { fontSize: 16, fontWeight: "800", color: COLORS.textMain },
  content: { paddingHorizontal: 20, paddingTop: 10 },
  timerBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: COLORS.inputBg,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  timerBadgeWarning: { backgroundColor: COLORS.warningBg },
  timerText: { fontSize: 12, fontWeight: "600", color: "#111111" },
  timerHighlight: { fontWeight: "800", color: COLORS.primaryDark },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  poster: { width: "100%", height: 140, borderRadius: 14 },
  eventTitle: { fontSize: 15, fontWeight: "800", color: COLORS.textMain },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  metaText: { fontSize: 12, fontWeight: "600", color: "#111111" },
  cardTitle: { fontSize: 14, fontWeight: "800", color: COLORS.textMain },
  priceRow: { flexDirection: "row", justifyContent: "space-between" },
  priceLabel: { fontSize: 12, fontWeight: "600", color: "#111111" },
  priceVal: { fontSize: 12, fontWeight: "700", color: COLORS.textMain },
  voucherInputRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  voucherInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: COLORS.inputBg,
    color: COLORS.textMain,
    borderWidth: 1,
    borderColor: COLORS.border,
    fontSize: 13,
  },
  applyVoucherBtn: {
    minHeight: 44,
    minWidth: 88,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: COLORS.primaryDark,
  },
  disabledVoucherBtn: { opacity: 0.55 },
  applyVoucherText: { color: COLORS.white, fontSize: 12, fontWeight: "800" },
  appliedVoucher: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
  },
  appliedVoucherText: { flexDirection: "row", alignItems: "center", gap: 8 },
  appliedVoucherCode: { color: COLORS.textMain, fontSize: 13, fontWeight: "800" },
  removeVoucherBtn: { minWidth: 94, alignItems: "center", paddingVertical: 8 },
  removeVoucherText: { color: COLORS.primaryDark, fontSize: 12, fontWeight: "800" },
  voucherMessage: { color: COLORS.primaryDark, fontSize: 12, fontWeight: "600" },
  voucherError: { color: COLORS.error },
  divider: { height: 1, backgroundColor: COLORS.border },
  totalLabel: { fontSize: 14, fontWeight: "800", color: COLORS.textMain },
  totalVal: { fontSize: 16, fontWeight: "800", color: COLORS.primaryDark },
  orderNumber: {
    textAlign: "center",
    fontSize: 11,
    color: "#111111",
    marginTop: 4,
  },
  errorText: { color: COLORS.textMain, fontSize: 14 },
  linkText: { color: COLORS.primaryDark, fontWeight: "700" },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.cardBg,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 12,
  },
  payBtn: { borderRadius: 16, overflow: "hidden" },
  payGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
  },
  payBtnText: { color: COLORS.white, fontSize: 15, fontWeight: "800" },
});