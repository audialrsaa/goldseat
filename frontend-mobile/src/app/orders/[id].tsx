import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useNavigation, useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import {
  getOrderSummary,
  parseExpiredAt,
  type OrderSummary,
} from "../../lib/orderService";

const COLORS = {
  bg: "#F8F9FA",
  card: "#FFFFFF",
  text: "#111111",
  border: "#EFEAEB",
  brand: "#C2607A",
  success: "#047857",
  warning: "#B45309",
  error: "#BE123C",
};

const ORDER_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  pending: { label: "Menunggu pembayaran", color: COLORS.warning, bg: "#FFFBEB" },
  paid: { label: "Dibayar", color: COLORS.success, bg: "#ECFDF5" },
  expired: { label: "Kedaluwarsa", color: COLORS.error, bg: "#FFF1F2" },
  cancelled: { label: "Dibatalkan", color: COLORS.error, bg: "#FFF1F2" },
};

function rupiah(value: unknown) {
  return `Rp${(Number(value) || 0).toLocaleString("id-ID")}`;
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = Number(Array.isArray(id) ? id[0] : id);
  const router = useRouter();
  const navigation = useNavigation();
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);

  useEffect(() => {
    let active = true;
    getOrderSummary(orderId)
      .then((data) => active && setSummary(data))
      .catch((e: any) => active && setError(e.message ?? "Gagal memuat detail pesanan."))
      .finally(() => undefined);
    return () => {
      active = false;
    };
  }, [orderId]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else router.replace("/orders" as Href);
  };

  if (error) {
    return (
      <View style={[styles.screen, styles.center]}>
        <TouchableOpacity style={styles.back} onPress={handleBack}>
          <Ionicons name="arrow-back" size={18} color={COLORS.text} />
          <Text style={styles.backText}>Pesanan Saya</Text>
        </TouchableOpacity>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }
  if (!summary) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" color={COLORS.brand} />
        <Text style={styles.bodyText}>Memuat detail pesanan...</Text>
      </View>
    );
  }

  const { order, event, lines } = summary;
  const orderStatus = ORDER_STATUS[order.status] ?? {
    label: order.status,
    color: COLORS.text,
    bg: "#F3F4F6",
  };
  const latestPayment = order.payments?.[order.payments.length - 1];
  const paymentStatus = latestPayment?.status
    ? latestPayment.status === "success"
      ? "Berhasil"
      : latestPayment.status === "pending"
        ? "Menunggu"
        : latestPayment.status === "expired"
          ? "Kedaluwarsa"
          : "Gagal"
    : order.status === "paid"
      ? "Berhasil"
      : "Belum dimulai";
  const expiry = parseExpiredAt(order.expired_at);
  const canContinue =
    order.status === "pending" &&
    order.items.length > 0 &&
    (!expiry || (now > 0 && expiry > now));

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity style={styles.back} onPress={handleBack}>
          <Ionicons name="arrow-back" size={18} color={COLORS.text} />
          <Text style={styles.backText}>Pesanan Saya</Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Nomor Pesanan</Text>
              <Text style={styles.orderNumber}>{order.order_number}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: orderStatus.bg }]}>
              <Text style={[styles.badgeText, { color: orderStatus.color }]}>
                {orderStatus.label}
              </Text>
            </View>
          </View>

          <View style={styles.separator} />
          <View style={styles.row}>
            <Text style={styles.bodyText}>Status pembayaran</Text>
            <Text style={styles.value}>{paymentStatus}</Text>
          </View>
          {latestPayment?.payment_method ? (
            <View style={styles.row}>
              <Text style={styles.bodyText}>Metode pembayaran</Text>
              <Text style={styles.value}>{latestPayment.payment_method}</Text>
            </View>
          ) : null}
          <View style={styles.row}>
            <Text style={styles.bodyText}>Total pembayaran</Text>
            <Text style={styles.value}>{rupiah(order.total)}</Text>
          </View>

          <View style={styles.separator} />
          <Text style={styles.sectionTitle}>{event?.title || "Detail tiket"}</Text>
          {lines.map(({ item, categoryName }) => (
            <View key={item.id} style={styles.ticketLine}>
              <Text style={styles.value}>{categoryName}</Text>
              <Text style={styles.bodyText}>{item.qty} tiket · {rupiah(item.subtotal)}</Text>
            </View>
          ))}

          <View style={styles.separator} />
          <View style={styles.row}>
            <Text style={styles.bodyText}>Subtotal Tiket</Text>
            <Text style={styles.value}>{rupiah(order.subtotal)}</Text>
          </View>
          {order.discount_amount > 0 ? (
            <View style={styles.row}>
              <Text style={styles.bodyText}>Diskon Voucher</Text>
              <Text style={styles.value}>- {rupiah(order.discount_amount)}</Text>
            </View>
          ) : null}
          <View style={styles.row}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{rupiah(order.total)}</Text>
          </View>

          {canContinue ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => router.push(`/payment/${order.id}` as Href)}
            >
              <Text style={styles.primaryButtonText}>Lanjutkan Pembayaran</Text>
            </TouchableOpacity>
          ) : null}
          {order.status === "paid" ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => router.push("/(tabs)/my-tickets" as Href)}
            >
              <Text style={styles.primaryButtonText}>Lihat Tiket Saya</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  center: { alignItems: "center", justifyContent: "center", padding: 20 },
  content: { padding: 16, paddingBottom: 36 },
  back: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  backText: { color: COLORS.text, fontSize: 14, fontWeight: "700" },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  label: { color: COLORS.text, fontSize: 12 },
  orderNumber: { color: COLORS.text, fontSize: 16, fontWeight: "800", marginTop: 3 },
  badge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  separator: { height: 1, backgroundColor: COLORS.border, marginVertical: 14 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 5,
  },
  bodyText: { color: COLORS.text, fontSize: 13 },
  value: { color: COLORS.text, fontSize: 13, fontWeight: "700", textAlign: "right" },
  sectionTitle: { color: COLORS.text, fontSize: 15, fontWeight: "800", marginBottom: 10 },
  ticketLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  totalLabel: { color: COLORS.text, fontSize: 14, fontWeight: "800" },
  totalValue: { color: COLORS.text, fontSize: 15, fontWeight: "800" },
  primaryButton: {
    alignItems: "center",
    backgroundColor: COLORS.brand,
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  primaryButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  errorText: { color: COLORS.error, textAlign: "center" },
});
