// src/app/user/events/[id]/booking.tsx
import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, useNavigation, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

import { createOrderWithItem } from "../../../lib/orderService";
import {
  fetchCategoriesByEvent,
  fetchEvent,
} from "../../../lib/ticketCategoryService";
import { formatEventDate } from "../../../lib/event-utils";

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  bg: "#F8F9FA",
  cardBg: "#FFFFFF",
  textMain: "#1F1A1C",
  textMuted: "#8C8388",
  border: "#EFEAEB",
  white: "#FFFFFF",
  rose: "#e11d48",
  disabled: "#F3F4F6",
};

function rupiah(n: any): string {
  if (n == null || Number.isNaN(Number(n))) return "Rp0";
  return "Rp" + Number(n).toLocaleString("id-ID");
}

const available = (c: any) =>
  Math.max(0, c.available ?? (c.stock ?? 0) - (c.sold ?? 0) - (c.reserved ?? 0));
const purchasable = (c: any) => c.active && available(c) > 0;
const maxQty = (c: any) =>
  Math.max(1, Math.min(available(c), c.max_qty_per_user ?? 6));

export default function UserBookingScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const navigation = useNavigation();

  const [event, setEvent] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      setLoading(true);
      setError("");
      try {
        const [ev, cats] = await Promise.all([
          fetchEvent(id as any),
          fetchCategoriesByEvent(id as any),
        ]);
        if (!active) return;
        const sorted = [...(cats as any[])].sort(
          (a: any, b: any) => Number(a.price) - Number(b.price)
        );
        setEvent(ev);
        setCategories(sorted);
        setSelectedId(
          (sorted.find((c: any) => purchasable(c)) as any)?.id ?? null
        );
      } catch (e: any) {
        if (active) setError(e?.message || "Gagal memuat data");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const selected = categories.find((c: any) => c.id === selectedId);

  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else router.replace("/events" as Href);
  };

  const submit = async () => {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      const order = await createOrderWithItem({
        ticketCategoryId: selected.id,
        qty,
      });
      router.replace(`/payment/${order.id}` as Href);
    } catch (e: any) {
      setMessage(e?.message || "Gagal memesan, coba lagi.");
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.centerStateText}>Memuat tiket...</Text>
      </View>
    );
  }

  if (error || !event) {
    return (
      <View style={styles.centerState}>
        <Ionicons
          name="alert-circle-outline"
          size={36}
          color={COLORS.primaryDark}
        />
        <Text style={styles.centerStateText}>
          {error || "Event tidak ditemukan."}
        </Text>
        <TouchableOpacity onPress={handleBack} style={styles.backLink}>
          <Text style={styles.backLinkText}>Kembali</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const subtotal = selected ? Number(selected.price) * qty : 0;

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={handleBack}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.textMain} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Pilih Tiket</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {event.title} • {formatEventDate(event.event_date)}
            </Text>
          </View>
        </View>

        {/* Daftar kategori */}
        {categories.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Belum ada tiket yang dijual.</Text>
          </View>
        ) : (
          categories.map((c: any) => {
            const isSelected = c.id === selectedId;
            const canBuy = purchasable(c);
            return (
              <TouchableOpacity
                key={c.id}
                activeOpacity={0.85}
                disabled={!canBuy}
                onPress={() => {
                  setSelectedId(c.id);
                  setQty(1);
                }}
                style={[
                  styles.categoryCard,
                  isSelected && styles.categoryCardSelected,
                  !canBuy && { opacity: 0.5 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.categoryName}>{c.name}</Text>
                  <Text style={styles.categoryStock}>
                    {canBuy
                      ? `Tersisa ${available(c)} tiket`
                      : "Tidak tersedia"}
                  </Text>
                </View>
                <Text style={styles.categoryPrice}>{rupiah(c.price)}</Text>
              </TouchableOpacity>
            );
          })
        )}

        {/* Ringkasan + qty */}
        <View style={styles.summaryCard}>
          {selected && (
            <View style={styles.qtyRow}>
              <Text style={styles.qtyLabel}>
                Jumlah (maks. {maxQty(selected)})
              </Text>
              <View style={styles.qtyControls}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Ionicons
                    name="remove"
                    size={16}
                    color={COLORS.primaryDark}
                  />
                </TouchableOpacity>
                <Text style={styles.qtyValue}>{qty}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() =>
                    setQty((q) => Math.min(maxQty(selected), q + 1))
                  }
                >
                  <Ionicons name="add" size={16} color={COLORS.primaryDark} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.subtotalRow}>
            <Text style={styles.subtotalLabel}>Subtotal</Text>
            <Text style={styles.subtotalValue}>{rupiah(subtotal)}</Text>
          </View>

          {message ? <Text style={styles.errorMsg}>{message}</Text> : null}

          <TouchableOpacity
            disabled={!selected || busy}
            onPress={submit}
            activeOpacity={0.9}
            style={[
              styles.submitBtn,
              (!selected || busy) && { opacity: 0.6 },
            ]}
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitGradient}
            >
              <Text style={styles.submitText}>
                {busy ? "Memproses..." : "Lanjutkan"}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 54 : 30,
    paddingBottom: 40,
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: COLORS.bg,
  },
  centerStateText: {
    marginTop: 12,
    color: COLORS.textMuted,
    textAlign: "center",
  },
  backLink: { marginTop: 16 },
  backLinkText: { color: COLORS.primaryDark, fontWeight: "700" },

  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 18,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 20, fontWeight: "800", color: COLORS.textMain },
  subtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },

  emptyCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 14,
  },
  emptyText: { color: COLORS.textMuted, fontSize: 13 },

  categoryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 10,
  },
  categoryCardSelected: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  categoryName: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textMain,
    marginBottom: 2,
  },
  categoryStock: { fontSize: 11, color: COLORS.textMuted },
  categoryPrice: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.primaryDark,
  },

  summaryCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginTop: 8,
  },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  qtyLabel: { fontSize: 13, fontWeight: "600", color: COLORS.textMain },
  qtyControls: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
  },
  qtyValue: { fontSize: 15, fontWeight: "800", color: COLORS.textMain },

  subtotalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  subtotalLabel: { fontSize: 13, fontWeight: "600", color: COLORS.textMain },
  subtotalValue: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.textMain,
  },

  errorMsg: {
    color: COLORS.rose,
    fontSize: 12,
    marginBottom: 10,
  },

  submitBtn: { borderRadius: 14, overflow: "hidden" },
  submitGradient: {
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: { color: COLORS.white, fontSize: 15, fontWeight: "700" },
});