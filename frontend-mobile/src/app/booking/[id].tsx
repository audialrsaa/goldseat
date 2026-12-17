// src/app/booking/[id].tsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Image,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, useNavigation, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../../constants/booking-colors";
import { formatRupiah, formatEventDate } from "../../lib/format";
import { notify } from "../../lib/notify";
import {
  fetchEvent,
  fetchCategoriesByEvent,
  isTicketPurchasable,
  type EventData,
  type TicketCategory,
} from "../../lib/ticketCategoryService";
import {
  applyOrderVoucher,
  createOrderWithItem,
  isSessionExpired,
  removeOrderVoucher,
  updateOrderItem,
  type Order,
} from "../../lib/orderService";

const available = (c: TicketCategory) =>
  Math.max(0, c.available ?? c.stock - c.sold - (c.reserved ?? 0));
const purchasable = (c: TicketCategory) => isTicketPurchasable(c);
const maxQtyFor = (c: TicketCategory) =>
  Math.max(1, Math.min(available(c), c.max_qty_per_user ?? 6));

export default function BookingSelectScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const eventId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [event, setEvent] = useState<EventData | null>(null);
  const [categories, setCategories] = useState<TicketCategory[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [draftOrder, setDraftOrder] = useState<Order | null>(null);
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherMessage, setVoucherMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
  const payableSubtotal = Number(draftOrder?.subtotal ?? subtotal);
  const discount = Number(draftOrder?.discount_amount ?? 0);
  const total = Number(draftOrder?.total ?? payableSubtotal);
  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else if (eventId) router.replace(`/concert/${eventId}` as Href);
    else router.replace("/(tabs)" as Href);
  };

  const updateSelection = async (categoryId: number, nextQty: number) => {
    const category = categories.find((item) => item.id === categoryId);
    if (!category || !purchasable(category) || submitting || voucherBusy) return;
    if (draftOrder?.items?.[0]) {
      setVoucherBusy(true);
      setVoucherMessage(null);
      try {
        const updated = await updateOrderItem(
          draftOrder.id,
          draftOrder.items[0].id,
          { ticketCategoryId: categoryId, qty: nextQty }
        );
        setDraftOrder(updated);
      } catch (e: any) {
        setVoucherMessage({
          type: "error",
          text: e.message ?? "Pilihan tiket gagal diperbarui.",
        });
        return;
      } finally {
        setVoucherBusy(false);
      }
    }
    setSelectedId(categoryId);
    setQty(nextQty);
  };

  const selectCategory = (c: TicketCategory) => {
    if (!purchasable(c)) return;
    void updateSelection(c.id, 1);
  };

  const applyVoucher = async () => {
    const code = voucherCode.trim();
    if (!selected || !code || voucherBusy || submitting) return;
    setVoucherBusy(true);
    setVoucherMessage(null);
    try {
      const order =
        draftOrder ??
        (await createOrderWithItem({
          ticketCategoryId: selected.id,
          qty,
        }));
      if (!draftOrder) setDraftOrder(order);
      const updated = await applyOrderVoucher(order.id, code);
      setDraftOrder({ ...order, ...updated });
      setVoucherCode("");
      setVoucherMessage({
        type: "success",
        text: `Voucher ${code} berhasil digunakan.`,
      });
    } catch (e: any) {
      setVoucherMessage({
        type: "error",
        text: e.message ?? "Voucher tidak valid atau tidak memenuhi syarat.",
      });
    } finally {
      setVoucherBusy(false);
    }
  };

  const deleteVoucher = async (code: string) => {
    if (!draftOrder || voucherBusy || submitting) return;
    setVoucherBusy(true);
    setVoucherMessage(null);
    try {
      const updated = await removeOrderVoucher(draftOrder.id, code);
      setDraftOrder({ ...draftOrder, ...updated });
      setVoucherMessage({ type: "success", text: "Voucher berhasil dihapus." });
    } catch (e: any) {
      setVoucherMessage({
        type: "error",
        text: e.message ?? "Voucher gagal dihapus.",
      });
    } finally {
      setVoucherBusy(false);
    }
  };

  const handleContinue = async () => {
    if (!selected || submitting || voucherBusy) return;
    setSubmitting(true);
    try {
      const order = draftOrder?.items?.[0]
        ? await updateOrderItem(
            draftOrder.id,
            draftOrder.items[0].id,
            { ticketCategoryId: selected.id, qty }
          )
        : await createOrderWithItem({
            ticketCategoryId: selected.id,
            qty,
          });
      router.push(`/booking/checkout/${order.id}` as Href);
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
        <TouchableOpacity onPress={handleBack} style={{ marginTop: 16 }}>
          <Text style={styles.linkText}>Kembali</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: Platform.OS === "ios" ? 54 : 42 }]}>
        <TouchableOpacity style={styles.iconBtn} onPress={handleBack}>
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
                disabled={!ok || voucherBusy || submitting}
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
                  color={active ? COLORS.primaryDark : COLORS.textMain}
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
                  disabled={voucherBusy || submitting || qty <= 1}
                  onPress={() =>
                    void updateSelection(selected.id, Math.max(1, qty - 1))
                  }
                >
                  <Ionicons name="remove" size={18} color={COLORS.primaryDark} />
                </TouchableOpacity>
                <Text style={styles.qtyText}>{qty}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  disabled={
                    voucherBusy ||
                    submitting ||
                    qty >= maxQtyFor(selected)
                  }
                  onPress={() =>
                    void updateSelection(
                      selected.id,
                      Math.min(maxQtyFor(selected), qty + 1)
                    )
                  }
                >
                  <Ionicons name="add" size={18} color={COLORS.primaryDark} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.voucherCard}>
            <Text style={styles.voucherTitle}>Punya Kode Voucher?</Text>
            {(draftOrder?.vouchers ?? []).map((voucher) => (
              <View key={voucher.voucher_code} style={styles.appliedVoucher}>
                <Text style={styles.appliedVoucherCode}>{voucher.voucher_code}</Text>
                <TouchableOpacity
                  disabled={voucherBusy || submitting}
                  onPress={() => deleteVoucher(voucher.voucher_code)}
                >
                  <Text style={styles.removeVoucherText}>Hapus Voucher</Text>
                </TouchableOpacity>
              </View>
            ))}
            <View style={styles.voucherInputRow}>
              <TextInput
                value={voucherCode}
                onChangeText={setVoucherCode}
                placeholder="Masukkan kode voucher"
                placeholderTextColor="#111111"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!voucherBusy && !submitting && !!selected}
                style={styles.voucherInput}
              />
              <TouchableOpacity
                disabled={!selected || !voucherCode.trim() || voucherBusy || submitting}
                onPress={applyVoucher}
                style={[
                  styles.voucherButton,
                  (!selected || !voucherCode.trim() || voucherBusy || submitting) &&
                    styles.disabledButton,
                ]}
              >
                {voucherBusy ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.voucherButtonText}>Gunakan</Text>
                )}
              </TouchableOpacity>
            </View>
            {voucherMessage ? (
              <Text
                style={[
                  styles.voucherMessage,
                  voucherMessage.type === "error" && styles.voucherError,
                ]}
              >
                {voucherMessage.text}
              </Text>
            ) : null}
            <View style={styles.voucherTotals}>
              <Text style={styles.voucherTotalLabel}>Subtotal Tiket</Text>
              <Text style={styles.voucherTotalValue}>{formatRupiah(payableSubtotal)}</Text>
              {discount > 0 ? (
                <>
                  <Text style={styles.voucherTotalLabel}>Voucher Diskon</Text>
                  <Text style={styles.voucherTotalValue}>- {formatRupiah(discount)}</Text>
                </>
              ) : null}
              <Text style={styles.voucherFinalLabel}>Total Pembayaran</Text>
              <Text style={styles.voucherFinalValue}>{formatRupiah(total)}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
        <View>
          <Text style={styles.footerLabel}>Total Pembayaran</Text>
          <Text style={styles.footerPrice}>{formatRupiah(total)}</Text>
        </View>
        <TouchableOpacity
          style={[
            styles.primaryBtn,
            (!selected || submitting || voucherBusy) && { opacity: 0.5 },
          ]}
          activeOpacity={0.85}
          disabled={!selected || submitting || voucherBusy}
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
  eventMeta: { fontSize: 12, color: "#111111", marginTop: 4 },
  sectionHeader: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 12,
  },
  emptyText: { fontSize: 13, color: "#111111" },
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
  categoryStock: { fontSize: 11, color: "#111111", marginTop: 2 },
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
    color: "#111111",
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
    color: COLORS.textMain,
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
  voucherCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginTop: 8,
  },
  voucherTitle: { color: COLORS.textMain, fontSize: 15, fontWeight: "800", marginBottom: 12 },
  appliedVoucher: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  appliedVoucherCode: { color: "#047857", fontWeight: "700" },
  removeVoucherText: { color: "#BE123C", fontSize: 12, fontWeight: "700" },
  voucherInputRow: { flexDirection: "row", gap: 8 },
  voucherInput: {
    flex: 1,
    minWidth: 0,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: COLORS.textMain,
  },
  voucherButton: {
    minWidth: 88,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: COLORS.primaryDark,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  disabledButton: { opacity: 0.55 },
  voucherButtonText: { color: COLORS.white, fontWeight: "700" },
  voucherMessage: { color: "#047857", fontSize: 12, marginTop: 10 },
  voucherError: { color: COLORS.error },
  voucherTotals: {
    display: "flex",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
    marginTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 12,
  },
  voucherTotalLabel: { width: "60%", color: COLORS.textMain, fontSize: 12 },
  voucherTotalValue: { width: "40%", color: COLORS.textMain, fontSize: 12, textAlign: "right" },
  voucherFinalLabel: { width: "60%", color: COLORS.textMain, fontSize: 13, fontWeight: "800" },
  voucherFinalValue: { width: "40%", color: COLORS.textMain, fontSize: 13, fontWeight: "800", textAlign: "right" },
});