// src/app/orders/index.tsx
import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useFocusEffect, useNavigation, useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { API_BASE, getToken } from "../../lib/api";

const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  paid: { label: "Dibayar", color: "#047857", bg: "#ecfdf5" },
  pending: { label: "Menunggu pembayaran", color: "#B45309", bg: "#fffbeb" },
  cancelled: { label: "Dibatalkan", color: "#be123c", bg: "#fff1f2" },
  expired: { label: "Kedaluwarsa", color: "#8C8388", bg: "#F3F4F6" },
  refunded: { label: "Sudah Refund", color: "#6D28D9", bg: "#F5F3FF" },
};

function getStatus(status?: string) {
  return (
    STATUS_META[status || ""] || {
      label: status || "-",
      color: "#8C8388",
      bg: "#F3F4F6",
    }
  );
}

function formatRupiah(n: any) {
  const num = Number(n);
  if (Number.isNaN(num)) return "Rp0";
  return "Rp" + num.toLocaleString("id-ID");
}

function formatDateTime(v?: string | null) {
  if (!v) return "-";
  const str = String(v).includes("T") || !String(v).includes(" ")
    ? String(v)
    : String(v).replace(" ", "T");
  const hasTz = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(str);
  const d = new Date(hasTz ? str : `${str}Z`);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  bg: "#F8F9FA",
  cardBg: "#FFFFFF",
  textMain: "#1F1A1C",
  textMuted: "#111111",
  border: "#EFEAEB",
};

export default function UserOrdersScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadOrders = useCallback(async () => {
    setError("");
    try {
      const token = await getToken();
      if (!token) {
        setOrders([]);
        return;
      }
      const res = await fetch(`${API_BASE}/orders/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || "Gagal memuat pesanan.");
      }
      setOrders(Array.isArray(json?.data) ? json.data : []);
    } catch (err: any) {
      setError(err?.message || "Gagal memuat pesanan.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadOrders();
  };
  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else router.replace("/(tabs)" as Href);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        <View style={styles.header}>
          <TouchableOpacity
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={18} color={COLORS.textMain} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Riwayat Pesanan</Text>
            <Text style={styles.subtitle}>
              {loading
                ? "Memuat pesanan..."
                : orders.length > 0
                ? `${orders.length} pesanan tercatat`
                : "Status pembayaran semua transaksimu ada di sini."}
            </Text>
          </View>
          <TouchableOpacity
            onPress={onRefresh}
            disabled={loading}
            style={styles.refreshBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="refresh" size={16} color={COLORS.textMain} />
          </TouchableOpacity>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color="#dc2626" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={{ marginTop: 10, color: COLORS.textMain }}>
              Memuat pesanan...
            </Text>
          </View>
        ) : orders.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIcon}>
              <Ionicons name="receipt-outline" size={26} color={COLORS.primaryDark} />
            </View>
            <Text style={styles.emptyTitle}>Belum ada pesanan</Text>
            <Text style={styles.emptyDesc}>
              Pesanan akan muncul di sini setelah kamu membeli tiket.
            </Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => router.push("/(tabs)" as Href)}
            >
              <Text style={styles.emptyBtnText}>Cari event</Text>
            </TouchableOpacity>
          </View>
        ) : (
          orders.map((order: any) => {
            const status = getStatus(order.status);
            const itemCount = Array.isArray(order.items) ? order.items.length : 0;

            return (
              <TouchableOpacity
                key={order.id}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Detail pesanan ${order.order_number}`}
                onPress={() => router.push(`/orders/${order.id}` as Href)}
                style={styles.orderCard}
              >
                <View style={styles.orderLeft}>
                  <View style={styles.iconBox}>
                    <Ionicons
                      name="receipt-outline"
                      size={20}
                      color={COLORS.primaryDark}
                    />
                  </View>
                </View>

                <View style={styles.orderBody}>
                  <View style={styles.orderMetaRow}>
                    <Text style={styles.orderNumber}>{order.order_number}</Text>
                    <View
                      style={[styles.statusBadge, { backgroundColor: status.bg }]}
                    >
                      <Text style={[styles.statusText, { color: status.color }]}>
                        {status.label}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.orderSub}>
                    {itemCount} item • {formatDateTime(order.created_at)}
                  </Text>

                  <View style={styles.orderTotalRow}>
                    <Text style={styles.orderTotalLabel}>Total</Text>
                    <Text style={styles.orderTotalValue}>
                      {formatRupiah(order.total)}
                    </Text>
                  </View>

                  {order.late_settlement ? (
                    <Text style={styles.lateBox}>
                      Pembayaran terdeteksi setelah pesanan berakhir.
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 24 },

  header: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  title: { fontSize: 20, fontWeight: "800", color: COLORS.textMain },
  subtitle: { fontSize: 12, color: COLORS.textMain, marginTop: 2 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.cardBg,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.cardBg,
    alignItems: "center",
    justifyContent: "center",
  },

  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
  },
  errorText: { color: "#dc2626", fontSize: 12, flex: 1 },

  loadingWrap: { alignItems: "center", paddingVertical: 40 },
  emptyWrap: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: COLORS.border,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 14, fontWeight: "700", color: COLORS.textMain },
  emptyDesc: {
    fontSize: 12,
    color: COLORS.textMain,
    marginTop: 4,
    textAlign: "center",
  },
  emptyBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  emptyBtnText: { color: "#fff", fontWeight: "700", fontSize: 12 },

  orderCard: {
    flexDirection: "row",
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
    marginBottom: 12,
  },
  orderLeft: {
    width: 56,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBox: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  orderBody: { flex: 1, padding: 14 },
  orderMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  orderNumber: { fontSize: 12, fontWeight: "700", color: COLORS.textMain },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  statusText: { fontSize: 10, fontWeight: "700" },
  orderSub: { fontSize: 11, color: COLORS.textMain, marginBottom: 8 },
  orderTotalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  orderTotalLabel: { fontSize: 11, color: COLORS.textMain },
  orderTotalValue: { fontSize: 14, fontWeight: "800", color: COLORS.textMain },
  lateBox: {
    marginTop: 8,
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fde68a",
    color: "#B45309",
    fontSize: 11,
  },
});