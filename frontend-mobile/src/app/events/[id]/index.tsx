// src/app/user/events/[id]/index.tsx
import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, useNavigation, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

import {
  API_BASE,
  formatEventTime,
  formatLongDate,
  formatPrice,
  getArtistName,
  getVenueName,
  isPastEvent,
  resolveEventImage,
} from "../../../lib/event-utils";
import {
  fetchCategoriesByEvent,
  isTicketPurchasable,
  type TicketCategory,
} from "../../../lib/ticketCategoryService";

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  bg: "#F8F9FA",
  textMain: "#1F1A1C",
  textBody: "#6B6468",
  textMuted: "#8C8388",
  white: "#FFFFFF",
  border: "#EFEAEB",
  cardBg: "#FFFFFF",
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
        <Ionicons name={icon} size={17} color={COLORS.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoText}>{value}</Text>
      </View>
    </View>
  );
}

function ContentCard({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: string;
}) {
  return (
    <View style={styles.contentCard}>
      <View style={styles.contentCardHeader}>
        <View style={styles.contentCardIcon}>
          <Ionicons name={icon} size={15} color={COLORS.primaryDark} />
        </View>
        <Text style={styles.contentCardTitle}>{title}</Text>
      </View>
      <Text style={styles.contentCardBody}>{children}</Text>
    </View>
  );
}

export default function UserEventDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const navigation = useNavigation();

  const [event, setEvent] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState<TicketCategory[]>([]);
  const [ticketLoading, setTicketLoading] = useState(true);
  const [ticketError, setTicketError] = useState("");
  const [ticketReloadKey, setTicketReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      setIsLoading(true);
      setError("");
      setEvent(null);
      try {
        const res = await fetch(`${API_BASE}/events/${id}`);
        const json = await res.json().catch(() => ({}));
        if (!active) return;

        if (res.status === 404) return;
        if (!res.ok || !json?.data) {
          throw new Error(json?.message || "Gagal memuat detail event.");
        }
        const data = json.data;
        if (data.publish_status && data.publish_status !== "published") return;
        setEvent(data);
      } catch (err: any) {
        if (active) setError(err?.message || "Gagal memuat detail event.");
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!event?.id) return;
    let active = true;
    setTicketLoading(true);
    setTicketError("");
    setCategories([]);

    fetchCategoriesByEvent(event.id)
      .then((result) => {
        if (active) setCategories(result);
      })
      .catch((err: any) => {
        if (active) {
          setTicketError(err?.message || "Gagal memuat kategori tiket.");
        }
      })
      .finally(() => {
        if (active) setTicketLoading(false);
      });

    return () => {
      active = false;
    };
  }, [event?.id, ticketReloadKey]);

  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else router.replace("/events" as Href);
  };

  if (isLoading) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.centerStateText}>Memuat detail...</Text>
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

  const past = isPastEvent(event);
  const activeCategories = categories.filter((category) => category.active);
  const availableCategories = categories.filter(isTicketPurchasable);
  const availablePrices = availableCategories
    .map((category) => Number(category.price))
    .filter(Number.isFinite);
  const priceValue =
    ticketLoading
      ? "Memuat harga..."
      : ticketError
        ? "Gagal memuat harga"
        : availablePrices.length
          ? formatPrice(Math.min(...availablePrices))
          : activeCategories.length === 0
            ? "Segera diumumkan"
            : "Tiket belum tersedia";
  const priceLabel =
    availablePrices.length === 1 ? "Harga tiket" : "Harga mulai";
  const artistName = getArtistName(event);
  const venueName = getVenueName(event);
  const time = event.start_time
    ? formatEventTime(event)
    : "Waktu segera diumumkan";
  const imageUrl = resolveEventImage(event);

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        {/* HERO */}
        <View style={styles.hero}>
          {imageUrl ? (
            <Image
              source={{ uri: imageUrl }}
              style={styles.heroImage}
              resizeMode="cover"
            />
          ) : (
            <LinearGradient
              colors={["#2B1A22", "#7A3550", "#C2607A"]}
              style={styles.heroImage}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Ionicons
                name="musical-notes"
                size={120}
                color="rgba(255,255,255,0.15)"
              />
            </LinearGradient>
          )}

          <LinearGradient
            colors={[
              "rgba(0,0,0,0.25)",
              "rgba(0,0,0,0.05)",
              "rgba(0,0,0,0.8)",
            ]}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />

          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={22} color={COLORS.white} />
          </TouchableOpacity>

          <View style={styles.heroContent}>
            <View style={styles.heroBadges}>
              {event.category_name && (
                <View style={styles.heroCategoryBadge}>
                  <Ionicons name="pricetag-outline" size={11} color="#fff" />
                  <Text style={styles.heroCategoryText}>
                    {event.category_name}
                  </Text>
                </View>
              )}
              {artistName ? (
                <View style={styles.heroArtistBadge}>
                  <Ionicons name="mic-outline" size={11} color="#fff" />
                  <Text style={styles.heroArtistText}>{artistName}</Text>
                </View>
              ) : null}
              {past && (
                <View style={styles.heroPastBadge}>
                  <Text style={styles.heroPastText}>Selesai</Text>
                </View>
              )}
            </View>
            <Text style={styles.heroTitle} numberOfLines={3}>
              {event.title}
            </Text>
          </View>
        </View>

        {/* CONTENT */}
        <View style={styles.contentWrap}>
          <View style={styles.infoCard}>
            <InfoRow
              icon="calendar-outline"
              label="Tanggal"
              value={formatLongDate(event.event_date)}
            />
            <InfoRow icon="time-outline" label="Waktu" value={time} />
            <InfoRow icon="location-outline" label="Lokasi" value={venueName} />
          </View>

          <ContentCard icon="document-text-outline" title="Deskripsi">
            {event.description || "Belum ada deskripsi untuk event ini."}
          </ContentCard>

          <ContentCard icon="shield-checkmark-outline" title="Syarat & Ketentuan">
            {event.rules || "Tidak ada syarat dan ketentuan khusus."}
          </ContentCard>
        </View>
      </ScrollView>

      {/* Bottom Bar */}
      <View style={styles.bottomBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.priceLabel}>
            {priceLabel}
          </Text>
          <Text
            style={styles.priceValue}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {priceValue}
          </Text>
        </View>

        {past ? (
          <View style={styles.disabledButton}>
            <Text style={styles.disabledButtonText}>Event telah selesai</Text>
          </View>
        ) : ticketLoading ? (
          <View style={styles.disabledButton}>
            <Text style={styles.disabledButtonText}>Memuat Tiket...</Text>
          </View>
        ) : ticketError ? (
          <TouchableOpacity
            style={styles.buyButton}
            activeOpacity={0.9}
            onPress={() => setTicketReloadKey((key) => key + 1)}
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.buyButtonGradient}
            >
              <Ionicons name="refresh" size={18} color={COLORS.white} />
              <Text style={styles.buyButtonText}>Coba Lagi</Text>
            </LinearGradient>
          </TouchableOpacity>
        ) : availableCategories.length === 0 ? (
          <View style={styles.disabledButton}>
            <Text style={styles.disabledButtonText}>Tiket Belum Tersedia</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.buyButton}
            activeOpacity={0.9}
            onPress={() =>
              router.push(`/events/${event.id}/booking` as Href)
            }
          >
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.buyButtonGradient}
            >
              <Ionicons name="ticket-outline" size={18} color={COLORS.white} />
              <Text style={styles.buyButtonText}>Beli Tiket</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: COLORS.bg,
  },
  centerStateText: { marginTop: 12, color: COLORS.textMuted, textAlign: "center" },
  backLink: { marginTop: 16 },
  backLinkText: { color: COLORS.primaryDark, fontWeight: "700" },

  hero: { height: 360, backgroundColor: "#1F1A1C", position: "relative" },
  heroImage: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  backButton: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : 40,
    left: 16,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroContent: { position: "absolute", left: 20, right: 20, bottom: 36 },
  heroBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  heroCategoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(194,96,122,0.9)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  heroCategoryText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  heroArtistBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  heroArtistText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  heroPastBadge: {
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  heroPastText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  heroTitle: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "800",
    lineHeight: 34,
  },

  contentWrap: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 20 },
  infoCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 16,
    marginBottom: 16,
  },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
  },
  infoLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: "600",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  infoText: { fontSize: 14, fontWeight: "700", color: COLORS.textMain },

  contentCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 14,
  },
  contentCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  contentCardIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
  },
  contentCardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textMain,
  },
  contentCardBody: {
    fontSize: 14,
    color: COLORS.textBody,
    lineHeight: 22,
  },

  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: Platform.OS === "ios" ? 32 : 18,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  priceLabel: { fontSize: 11, color: COLORS.textMuted, marginBottom: 2 },
  priceValue: { fontSize: 20, fontWeight: "800", color: COLORS.primaryDark },
  buyButton: { borderRadius: 14, overflow: "hidden" },
  buyButtonGradient: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  buyButtonText: { color: COLORS.white, fontSize: 15, fontWeight: "700" },
  disabledButton: {
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  disabledButtonText: {
    color: COLORS.textMuted,
    fontWeight: "700",
    fontSize: 13,
  },
});