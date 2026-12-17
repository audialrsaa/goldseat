// src/app/user/tickets/index.tsx
import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { getToken, API_BASE } from "../../lib/api";

const STATUS_META: Record<
  string,
  { label: string; color: string; bg: string }
> = {
  issued: { label: "Aktif", color: "#047857", bg: "#ecfdf5" },
  used: { label: "Sudah Check-in", color: "#047857", bg: "#ecfdf5" },
  transferred: { label: "Dipindahtangankan", color: "#6d28d9", bg: "#f5f3ff" },
  cancelled: { label: "Dibatalkan", color: "#be123c", bg: "#fff1f2" },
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

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  bg: "#F8F9FA",
  cardBg: "#FFFFFF",
  textMain: "#1F1A1C",
  textMuted: "#8C8388",
  textLight: "#A1A1AA",
  border: "#EFEAEB",
};

export default function UserTicketsScreen() {
  const router = useRouter();
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadTickets = useCallback(async () => {
    setError("");
    try {
      const token = await getToken();
      if (!token) {
        setTickets([]);
        return;
      }
      const res = await fetch(`${API_BASE}/tickets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || "Gagal memuat daftar tiket.");
      }
      setTickets(Array.isArray(json?.data) ? json.data : []);
    } catch (err: any) {
      setError(err?.message || "Gagal memuat daftar tiket.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadTickets();
    }, [loadTickets])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadTickets();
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
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Tiket Konser</Text>
            <Text style={styles.subtitle}>
              {loading
                ? "Memuat tiket..."
                : tickets.length > 0
                ? `${tickets.length} tiket tersimpan`
                : "Tiket yang kamu beli akan muncul di sini."}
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
            <Ionicons
              name="alert-circle-outline"
              size={16}
              color="#dc2626"
            />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={{ marginTop: 10, color: COLORS.textMuted }}>
              Memuat tiket...
            </Text>
          </View>
        ) : tickets.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="ticket-outline"
                size={26}
                color={COLORS.primaryDark}
              />
            </View>
            <Text style={styles.emptyTitle}>Belum ada tiket</Text>
            <Text style={styles.emptyDesc}>
              Beli tiket konser favoritmu, nanti muncul di sini.
            </Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => router.push("/(tabs)" as Href)}
            >
              <Text style={styles.emptyBtnText}>Cari event</Text>
            </TouchableOpacity>
          </View>
        ) : (
          tickets.map((ticket: any) => {
            const status = getStatus(ticket.status);
            const inactive =
              ticket.status === "used" || ticket.status === "cancelled";
            const eventTitle =
              ticket.event_title ||
              ticket.event?.title ||
              ticket.ticket_category?.event?.title;

            return (
              <TouchableOpacity
                key={ticket.id}
                activeOpacity={0.85}
                onPress={() =>
                  router.push(`/user/tickets/${ticket.id}` as Href)
                }
                style={styles.ticketCard}
              >
                <View
                  style={[
                    styles.ticketLeft,
                    inactive && { backgroundColor: "#F3F4F6" },
                  ]}
                >
                  <Ionicons
                    name="ticket"
                    size={22}
                    color={inactive ? COLORS.textLight : COLORS.primaryDark}
                  />
                </View>

                <View style={styles.ticketBody}>
                  {eventTitle && (
                    <Text style={styles.eventTitle} numberOfLines={1}>
                      {eventTitle}
                    </Text>
                  )}

                  <View style={styles.ticketMetaRow}>
                    <Text style={styles.ticketNumber}>
                      {ticket.ticket_number}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: status.bg },
                      ]}
                    >
                      <Text
                        style={[styles.statusText, { color: status.color }]}
                      >
                        {status.label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Pemilik</Text>
                    <Text style={styles.detailValue} numberOfLines={1}>
                      {ticket.owner_name || "-"}
                    </Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>QR</Text>
                    <Text
                      style={styles.detailValueMono}
                      numberOfLines={1}
                    >
                      {ticket.qr_code || "-"}
                    </Text>
                  </View>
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
  subtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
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
    color: COLORS.textMuted,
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

  ticketCard: {
    flexDirection: "row",
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
    marginBottom: 12,
  },
  ticketLeft: {
    width: 60,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
  },
  ticketBody: {
    flex: 1,
    padding: 14,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
    borderStyle: "dashed",
  },
  eventTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textMain,
    marginBottom: 4,
  },
  ticketMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  ticketNumber: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textMain,
    letterSpacing: 0.3,
  },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  statusText: { fontSize: 10, fontWeight: "700" },

  detailRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  detailLabel: { width: 56, fontSize: 11, color: COLORS.textMuted },
  detailValue: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.textMain,
  },
  detailValueMono: {
    flex: 1,
    fontSize: 11,
    color: COLORS.textLight,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
});