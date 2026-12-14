// src/app/booking/[id].tsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../../constants/booking-colors";
import { formatRupiah, formatEventDate } from "../../lib/format";
import { notify } from "../../lib/notify";
import {
  fetchEvent,
  fetchCategoriesByEvent,
  type EventData,
  type TicketCategory,
} from "../../lib/ticketCategoryService";
import { createOrderWithItem, isSessionExpired } from "../../lib/orderService";

const available = (c: TicketCategory) =>
  Math.max(0, c.available ?? c.stock - c.sold - (c.reserved ?? 0));
const purchasable = (c: TicketCategory) => c.active && available(c) > 0;
const maxQtyFor = (c: TicketCategory) =>
  Math.max(1, Math.min(available(c), c.max_qty_per_user ?? 6));

export default function BookingSelectScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [event, setEvent] = useState<EventData | null>(null);
  const [categories, setCategories] = useState<TicketCategory[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;

    (async () => {
      try {
        const [ev, cats] = await Promise.all([
          fetchEvent(eventId),
          fetchCategoriesByEvent(eventId),
        ]);
        if (cancelled) return;

        const sorted = [...cats].sort((a, b) => a.price - b.price);
        setEvent(ev);
        setCategories(sorted);
        setSelectedId(sorted.find(purchasable)?.id ?? null);
      } catch (e: any) {
        if (!cancelled) setError(e.message ?? "Gagal memuat data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const selected = categories.find((c) => c.id === selectedId) ?? null;
  const subtotal = selected ? selected.price * qty : 0;

  const selectCategory = (c: TicketCategory) => {
    if (!purchasable(c)) return;
    setSelectedId(c.id);
    setQty(1);
  };

  const handleContinue = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      const order = await createOrderWithItem({
        ticketCategoryId: selected.id,
        qty,
      });
      router.replace(`/booking/checkout/${order.id}` as Href);
    } catch (e: any) {
      setSubmitting(false);

      if (isSessionExpired(e)) {
        notify("Sesi habis", "Silakan login lagi untuk melanjutkan pemesanan.");
        router.replace("/(auth)/login" as Href);
        return;
      }

      notify("Gagal memesan", e.message ?? "Silakan coba lagi");
    }
  };

  if (loading) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (error || !event) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Text style={styles.errorText}>{error ?? "Event tidak ditemukan"}</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={styles.linkText}>Kembali</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Platform.OS === "ios" ? 54 : 42 }]}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={20} color={COLORS.textMain} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pilih Tiket</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 160 }}
      >
        <View style={styles.content}>
          {/* Event */}
          <View style={styles.eventCard}>
            {event.poster ? (
              <Image source={{ uri: event.poster }} style={styles.eventThumb} />
            ) : (
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryDark]}
                style={[styles.eventThumb, styles.center]}
              >
                <Ionicons name="musical-notes" size={24} color={COLORS.white} />
              </LinearGradient>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.eventTitle} numberOfLines={2}>
                {event.title}
              </Text>
              <Text style={styles.eventMeta}>
                {formatEventDate(event.event_date, event.start_time)}
              </Text>
            </View>
          </View>

          {/* Kategori */}
          <Text style={styles.sectionHeader}>Kategori Tiket</Text>

          {categories.length === 0 && (
            <Text style={styles.emptyText}>
              Belum ada tiket yang dijual untuk event ini.
            </Text>
          )}

          {categories.map((c) => {
            const ok = purchasable(c);
            const active = c.id === selectedId;
            return (
              <TouchableOpacity
                key={c.id}
                activeOpacity={0.85}
                disabled={!ok}
                onPress={() => selectCategory(c)}
                style={[
                  styles.categoryCard,
                  active && styles.categoryCardActive,
                  !ok && { opacity: 0.5 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.categoryName}>{c.name}</Text>
                  <Text style={styles.categoryStock}>
                    {ok ? `Tersisa ${available(c)} tiket` : "Tidak tersedia"}
                  </Text>
                </View>
                <Text style={styles.categoryPrice}>{formatRupiah(c.price)}</Text>
                <Ionicons
                  name={active ? "radio-button-on" : "radio-button-off"}
                  size={22}
                  color={active ? COLORS.primaryDark : COLORS.textLight}
                />
              </TouchableOpacity>
            );
          })}

          {/* Jumlah */}
          {selected && (
            <View style={styles.qtyCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.categoryName}>Jumlah Tiket</Text>
                <Text style={styles.categoryStock}>
                  Maks. {maxQtyFor(selected)} tiket
                </Text>
              </View>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Ionicons name="remove" size={18} color={COLORS.primaryDark} />
                </TouchableOpacity>
                <Text style={styles.qtyText}>{qty}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() =>
                    setQty((q) => Math.min(maxQtyFor(selected), q + 1))
                  }
                >
                  <Ionicons name="add" size={18} color={COLORS.primaryDark} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
        <View>
          <Text style={styles.footerLabel}>Subtotal</Text>
          <Text style={styles.footerPrice}>{formatRupiah(subtotal)}</Text>
        </View>
        <TouchableOpacity
          style={[styles.primaryBtn, (!selected || submitting) && { opacity: 0.5 }]}
          activeOpacity={0.85}
          disabled={!selected || submitting}
          onPress={handleContinue}
        >
          <LinearGradient
            colors={[COLORS.primary, COLORS.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.primaryBtnGradient}
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Text style={styles.primaryBtnText}>Lanjutkan</Text>
                <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
              </>
            )}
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
  headerTitle: { fontSize: 16, fontWeight: "700", color: COLORS.textMain },
  content: { paddingHorizontal: 20, paddingTop: 12 },
  eventCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 14,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  eventThumb: { width: 64, height: 80, borderRadius: 12 },
  eventTitle: { fontSize: 15, fontWeight: "800", color: COLORS.textMain },
  eventMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  sectionHeader: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 12,
  },
  emptyText: { fontSize: 13, color: COLORS.textMuted },
  categoryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  categoryCardActive: { borderColor: COLORS.primaryDark, backgroundColor: "#FFF8F9" },
  categoryName: { fontSize: 14, fontWeight: "800", color: COLORS.textMain },
  categoryStock: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  categoryPrice: { fontSize: 14, fontWeight: "800", color: COLORS.primaryDark },
  qtyCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    padding: 16,
    marginTop: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stepper: { flexDirection: "row", alignItems: "center", gap: 14 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyText: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.textMain,
    minWidth: 20,
    textAlign: "center",
  },
  errorText: { color: COLORS.textMain, fontSize: 14 },
  linkText: { color: COLORS.primaryDark, fontWeight: "700" },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: COLORS.cardBg,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 12,
  },
  footerLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.textLight,
    textTransform: "uppercase",
  },
  footerPrice: { fontSize: 20, fontWeight: "800", color: COLORS.textMain },
  primaryBtn: { borderRadius: 16, overflow: "hidden" },
  primaryBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 26,
    paddingVertical: 14,
    minWidth: 150,
  },
  primaryBtnText: { color: COLORS.white, fontSize: 14, fontWeight: "700" },
});