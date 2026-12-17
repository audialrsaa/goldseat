// src/app/user/tickets/[id].tsx
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Share,
} from "react-native";
import {
  useLocalSearchParams,
  useRouter,
  useNavigation,
  type Href,
} from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import QRCode from "react-native-qrcode-svg";

import { getToken, API_BASE } from "../../lib/api";
import {
  formatEventDate,
  formatEventTime,
} from "../../lib/event-utils";

const STATUS_META: Record<
  string,
  { label: string; color: string; bg: string }
> = {
  issued: { label: "Aktif", color: "#047857", bg: "#ecfdf5" },
  used: { label: "Sudah Check-in", color: "#047857", bg: "#ecfdf5" },
  transferred: { label: "Dipindahtangankan", color: "#6d28d9", bg: "#f5f3ff" },
  cancelled: { label: "Dibatalkan", color: "#be123c", bg: "#fff1f2" },
};

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  bg: "#F8F9FA",
  cardBg: "#FFFFFF",
  textMain: "#1F1A1C",
  textMuted: "#8C8388",
  border: "#EFEAEB",
  white: "#FFFFFF",
};

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={16} color={COLORS.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

export default function UserTicketDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const ticketId = String(Array.isArray(id) ? id[0] : id);
  const router = useRouter();
  const navigation = useNavigation();

  const [ticket, setTicket] = useState<any>(null);
  const [event, setEvent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const qrRef = useRef<any>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const token = await getToken();
        if (!token) throw new Error("Sesi habis, silakan login ulang.");

        const res = await fetch(`${API_BASE}/tickets`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.message || "Gagal memuat tiket.");
        }

        const list = Array.isArray(json?.data) ? json.data : [];
        const found = list.find(
          (t: any) => String(t.id) === String(ticketId)
        );

        if (!found) {
          if (active) {
            setTicket(null);
            setLoading(false);
          }
          return;
        }

        let eventData =
          found?.event ||
          found?.ticket_category?.event ||
          found?.order_item?.ticket_category?.event ||
          null;

        const eventId =
          found?.event_id ||
          found?.event?.id ||
          found?.ticket_category?.event_id ||
          found?.order_item?.ticket_category?.event_id;

        if (eventId && !eventData?.title) {
          const eventRes = await fetch(`${API_BASE}/events/${eventId}`).catch(
            () => null
          );
          const eventJson = await eventRes?.json().catch(() => null);
          if (eventRes?.ok && eventJson?.data) eventData = eventJson.data;
        }

        if (!active) return;
        setTicket(found);
        setEvent(eventData);
      } catch (err: any) {
        if (active) setError(err?.message || "Gagal memuat tiket.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [ticketId]);

  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else router.replace("/(tabs)/my-tickets" as Href);
  };

  const handleShare = async () => {
    if (!ticket) return;
    try {
      await Share.share({
        message: `Tiket ${ticket.ticket_number}\nQR: ${ticket.qr_code}\nEvent: ${
          event?.title || ticket.event_title || ""
        }`,
      });
    } catch {
      // diam
    }
  };

  if (loading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (error || !ticket) {
    return (
      <View style={styles.centerState}>
        <Ionicons
          name="alert-circle-outline"
          size={36}
          color={COLORS.primaryDark}
        />
        <Text style={styles.centerStateText}>
          {error || "Tiket tidak ditemukan."}
        </Text>
        <TouchableOpacity onPress={handleBack} style={{ marginTop: 16 }}>
          <Text style={{ color: COLORS.primaryDark, fontWeight: "700" }}>
            Kembali
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  const status = STATUS_META[ticket.status] || {
    label: ticket.status || "-",
    color: COLORS.textMuted,
    bg: "#F3F4F6",
  };

  const venue =
    (typeof event?.venue === "string" ? event.venue : event?.venue?.name) ||
    ticket?.venue ||
    null;

  const eventTitle =
    event?.title ||
    ticket?.event_title ||
    ticket?.event?.title ||
    ticket?.ticket_category?.event?.title ||
    "E-Ticket";

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <TouchableOpacity
          style={styles.backBtn}
          onPress={handleBack}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-back" size={18} color={COLORS.textMuted} />
          <Text style={styles.backText}>Semua tiket</Text>
        </TouchableOpacity>

        <View style={styles.ticketCard}>
          <View style={styles.ticketHeader}>
            <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
              <Text style={[styles.statusText, { color: status.color }]}>
                {status.label}
              </Text>
            </View>
            <Text style={styles.eventTitle} numberOfLines={2}>
              {eventTitle}
            </Text>
            {ticket.ticket_category_name ? (
              <Text style={styles.categoryName}>
                {ticket.ticket_category_name}
              </Text>
            ) : null}
          </View>

          <View style={styles.infoWrap}>
            {event?.event_date && (
              <InfoRow
                icon="calendar-outline"
                label="Tanggal"
                value={formatEventDate(event.event_date)}
              />
            )}
            {event?.start_time && (
              <InfoRow
                icon="time-outline"
                label="Waktu"
                value={formatEventTime(event)}
              />
            )}
            {venue && (
              <InfoRow icon="location-outline" label="Lokasi" value={venue} />
            )}
            <InfoRow
              icon="person-outline"
              label="Pemilik"
              value={ticket.owner_name || "-"}
            />
          </View>

          <View style={styles.qrWrap}>
            {ticket.status === "issued" && ticket.qr_code ? (
              <>
                <View style={{ padding: 12, backgroundColor: "#fff" }}>
                  <QRCode
                    value={String(ticket.qr_code)}
                    size={190}
                    color="#111"
                    backgroundColor="#fff"
                    getRef={(ref: any) => (qrRef.current = ref)}
                  />
                </View>
                <Text style={styles.qrHint}>
                  Tunjukkan QR ini ke petugas di pintu masuk
                </Text>
              </>
            ) : (
              <Text style={styles.qrHint}>
                {ticket.status === "used"
                  ? "QR tidak aktif setelah check-in"
                  : "QR tidak tersedia untuk tiket ini"}
              </Text>
            )}
            <Text style={styles.ticketNumber}>{ticket.ticket_number}</Text>
          </View>
        </View>

        {ticket.status === "issued" && ticket.qr_code && (
          <TouchableOpacity
            onPress={handleShare}
            style={styles.secondaryBtn}
            activeOpacity={0.85}
          >
            <Ionicons
              name="share-outline"
              size={18}
              color={COLORS.primaryDark}
            />
            <Text style={styles.secondaryBtnText}>Bagikan QR</Text>
          </TouchableOpacity>
        )}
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

  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 14,
  },
  backText: { fontSize: 13, fontWeight: "600", color: COLORS.textMuted },

  ticketCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
  },
  ticketHeader: {
    backgroundColor: "#FDF0F4",
    padding: 18,
  },
  statusBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 10,
  },
  statusText: { fontSize: 11, fontWeight: "700" },
  eventTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.textMain,
    lineHeight: 24,
  },
  categoryName: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },

  infoWrap: { padding: 18, gap: 14 },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: COLORS.textMuted,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  infoValue: { fontSize: 14, fontWeight: "700", color: COLORS.textMain },

  qrWrap: {
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    borderStyle: "dashed",
    padding: 24,
  },
  qrHint: {
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: "center",
    marginTop: 12,
  },
  ticketNumber: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.textMain,
    marginTop: 10,
    letterSpacing: 0.4,
  },

  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.cardBg,
  },
  secondaryBtnText: {
    color: COLORS.primaryDark,
    fontWeight: "700",
    fontSize: 13,
  },
});