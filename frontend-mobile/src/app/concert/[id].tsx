// src/app/concert/[id].tsx
import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Image,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter, useNavigation } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { ENDPOINTS } from "../../lib/api";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  bg: "#F8F9FA", // Background sedikit abu-abu agar card putih menonjol
  textMain: "#1F1A1C",
  textBody: "#5E5559",
  textMuted: "#8C8388",
  white: "#FFFFFF",
  border: "#EFEAEB",
  cardBg: "#FFFFFF",
};

// "13:00:00" -> "13:00"
const formatTime = (time?: string | null) => (time ? time.slice(0, 5) : null);

export default function ConcertDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const navigation = useNavigation();

  const [event, setEvent] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchEventDetail = async () => {
      try {
        const response = await fetch(`${ENDPOINTS.events}${id}`, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        });
        const json = await response.json();

        if (json.status === "success") {
          setEvent(json.data);
        } else {
          console.error("Gagal mengambil detail event:", json.message);
        }
      } catch (error) {
        console.error("Error fetch detail:", error);
      } finally {
        setIsLoading(false);
      }
    };

    if (id) fetchEventDetail();
  }, [id]);

  const handleBack = () => {
    if (navigation.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 12, color: COLORS.textMuted }}>Memuat detail...</Text>
      </View>
    );
  }

  if (!event) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <Text style={{ color: COLORS.textMain }}>Event tidak ditemukan.</Text>
        <TouchableOpacity onPress={handleBack} style={{ marginTop: 20 }}>
          <Text style={{ color: COLORS.primary }}>Kembali</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const dateObj = event.event_date ? new Date(event.event_date) : new Date();
  const formattedDate = dateObj.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const startTime = formatTime(event.start_time) || "TBA";
  const endTime = formatTime(event.end_time) || "Selesai";
  const artistName = event.artist?.name;
  const venueName = event.venue?.name || "Venue TBA";

  const displayPrice = event.price
    ? `Rp ${Number(event.price).toLocaleString("id-ID")}`
    : "Rp 750.000";

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }} // Space untuk bottom bar
      >
        {/* --- HERO IMAGE --- */}
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: event.poster || event.banner || "https://via.placeholder.com/600" }}
            style={styles.heroImage}
            resizeMode="cover"
          />

          <LinearGradient
            colors={["rgba(0,0,0,0.4)", "transparent", "rgba(0,0,0,0.8)"]}
            locations={[0, 0.4, 1]}
            style={styles.gradientOverlay}
          />

          <TouchableOpacity style={styles.backButton} onPress={handleBack} activeOpacity={0.8}>
            <Ionicons name="arrow-back" size={22} color={COLORS.white} />
          </TouchableOpacity>

          {/* Judul & Artis di atas gambar */}
          <View style={styles.heroText}>
            {artistName && (
              <View style={styles.artistBadge}>
                <Ionicons name="mic" size={12} color={COLORS.white} />
                <Text style={styles.artistBadgeText}>{artistName}</Text>
              </View>
            )}
            <Text style={styles.title} numberOfLines={3}>
              {event.title}
            </Text>
          </View>
        </View>

        {/* --- KONTEN DETAIL --- */}
        <View style={styles.contentContainer}>
          
          {/* Info Card List */}
          <View style={styles.infoCard}>
            <View style={[styles.infoRow, styles.infoRowBorder]}>
              <View style={styles.iconWrap}>
                <Ionicons name="calendar-outline" size={20} color={COLORS.primary} />
              </View>
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Tanggal</Text>
                <Text style={styles.infoText}>{formattedDate}</Text>
              </View>
            </View>

            <View style={[styles.infoRow, styles.infoRowBorder]}>
              <View style={styles.iconWrap}>
                <Ionicons name="time-outline" size={20} color={COLORS.primary} />
              </View>
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Waktu</Text>
                <Text style={styles.infoText}>{startTime} - {endTime} WIB</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <View style={styles.iconWrap}>
                <Ionicons name="location-outline" size={20} color={COLORS.primary} />
              </View>
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Lokasi</Text>
                <Text style={styles.infoText} numberOfLines={2}>{venueName}</Text>
              </View>
            </View>
          </View>

          {/* Deskripsi */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="document-text-outline" size={18} color={COLORS.textMain} />
              <Text style={styles.sectionTitle}>Deskripsi</Text>
            </View>
            <Text style={styles.description}>
              {event.description || "Belum ada deskripsi untuk event ini."}
            </Text>
          </View>

          {/* Syarat & Ketentuan */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.textMain} />
              <Text style={styles.sectionTitle}>Syarat & Ketentuan</Text>
            </View>
            <Text style={styles.description}>
              {event.rules || "Tidak ada syarat dan ketentuan khusus."}
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* --- BOTTOM ACTION BAR --- */}
      <View style={styles.bottomBar}>
        <View>
          <Text style={styles.priceLabel}>Harga Mulai</Text>
          <Text style={styles.priceValue}>{displayPrice}</Text>
        </View>

        <TouchableOpacity
          style={styles.buyButton}
          activeOpacity={0.9}
          onPress={() => {
            router.push(`/booking/${event.id}`);
          }}
        >
          <LinearGradient
            colors={[COLORS.primary, COLORS.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.buyButtonGradient}
          >
            <Text style={styles.buyButtonText}>Beli Tiket</Text>
            <Ionicons name="ticket" size={18} color={COLORS.white} style={{ marginLeft: 8 }} />
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },

  // --- HERO IMAGE ---
  imageContainer: {
    width: SCREEN_WIDTH,
    height: 420,
    position: "relative",
    backgroundColor: "#000",
    overflow: "hidden",
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  gradientOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  backButton: {
    position: "absolute",
    top: 50,
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  heroText: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 44,
  },
  artistBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  artistBadgeText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 4,
  },
  title: {
    fontSize: 32,
    fontWeight: "900",
    color: COLORS.white,
    lineHeight: 38,
    letterSpacing: -0.5,
  },

  // --- CONTENT ---
  contentContainer: {
    backgroundColor: COLORS.bg,
    marginTop: -24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 24,
    zIndex: 5,
  },

  // --- INFO CARD ---
  infoCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
    marginBottom: 24,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    gap: 16,
  },
  infoRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#FFF0F3", // Pink pudar
    alignItems: "center",
    justifyContent: "center",
  },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: "600",
    marginBottom: 2,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  infoText: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textMain,
  },

  // --- SECTIONS ---
  section: { marginBottom: 24 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.textMain,
  },
  description: {
    fontSize: 15,
    color: COLORS.textBody,
    lineHeight: 26,
  },

  // --- BOTTOM BAR ---
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.white,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: Platform.OS === "ios" ? 34 : 20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: -4 },
    elevation: 15,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  priceLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: "500",
    marginBottom: 4,
  },
  priceValue: {
    fontSize: 22,
    color: COLORS.primaryDark,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  buyButton: {
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: COLORS.primaryDark,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  buyButtonGradient: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 28,
    paddingVertical: 16,
  },
  buyButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: "700",
  },
});