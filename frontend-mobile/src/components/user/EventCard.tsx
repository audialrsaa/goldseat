// src/components/user/EventCard.tsx
import { View, Text, StyleSheet, Image, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter, type Href } from "expo-router";

import {
  formatEventDate,
  formatEventTime,
  formatPrice,
  getVenueName,
  isPastEvent,
  resolveEventImage,
} from "../../lib/event-utils";

export const COLORS = {
  primary: "#F191AC",
  primaryLight: "#F4BBC9",
  primaryDark: "#C2607A",
  bg: "#F8F9FA",
  cardBg: "#FFFFFF",
  inputBg: "#F3F4F6",
  textMain: "#1F1A1C",
  textMuted: "#8C8388",
  textLight: "#A1A1AA",
  white: "#FFFFFF",
  border: "#EFEAEB",
  shadow: "rgba(0,0,0,0.05)",
};

export function EventCover({
  src,
  variant = "card",
}: {
  src?: string;
  variant?: "card" | "hero";
}) {
  if (!src) {
    if (variant === "hero") {
      return (
        <LinearGradient
          colors={["#2B1A22", "#7A3550", "#C2607A"]}
          style={styles.coverFallbackHero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <Ionicons
            name="musical-notes"
            size={64}
            color="rgba(255,255,255,0.15)"
          />
        </LinearGradient>
      );
    }
    return (
      <View style={styles.coverFallbackCard}>
        <Ionicons
          name="musical-notes"
          size={28}
          color="rgba(194,96,122,0.5)"
        />
      </View>
    );
  }
  return (
    <Image source={{ uri: src }} style={styles.coverImage} resizeMode="cover" />
  );
}

export default function EventCard({
  ev,
  highlighted = false,
}: {
  ev: any;
  highlighted?: boolean;
}) {
  const router = useRouter();
  const past = isPastEvent(ev);
  const price = formatPrice(ev.price);
  const time = formatEventTime(ev);
  const venue = getVenueName(ev);

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => router.push(`/concert/${ev.id}` as Href)}
      style={[styles.card, highlighted && styles.cardHighlighted]}
    >
      <View style={styles.coverWrap}>
        <EventCover src={resolveEventImage(ev)} variant="card" />

        {ev.category_name && !past && (
          <View style={styles.categoryBadge}>
            <Ionicons
              name="pricetag-outline"
              size={10}
              color={COLORS.primaryDark}
            />
            <Text style={styles.categoryText}>{ev.category_name}</Text>
          </View>
        )}

        {past && (
          <View style={styles.pastBadge}>
            <Text style={styles.pastText}>Selesai</Text>
          </View>
        )}
      </View>

      <View style={styles.body}>
        <View style={styles.dateRow}>
          <Ionicons
            name="calendar-outline"
            size={12}
            color={past ? COLORS.textMuted : COLORS.primary}
          />
          <Text style={[styles.dateText, past && { color: COLORS.textMuted }]}>
            {formatEventDate(ev.event_date)}
            {time ? ` • ${time}` : ""}
          </Text>
        </View>

        <Text style={styles.title} numberOfLines={1}>
          {ev.title}
        </Text>

        <View style={styles.venueRow}>
          <Ionicons
            name="location-outline"
            size={12}
            color={COLORS.textMuted}
          />
          <Text style={styles.venueText} numberOfLines={1}>
            {venue}
          </Text>
        </View>

        <View style={styles.footer}>
          {price ? (
            <View>
              <Text style={styles.priceLabel}>Mulai dari</Text>
              <Text style={styles.priceValue}>{price}</Text>
            </View>
          ) : (
            <Text style={styles.priceFallback}>Harga segera diumumkan</Text>
          )}
          <View style={styles.detailRow}>
            <Text style={styles.detailText}>Detail</Text>
            <Ionicons
              name="chevron-forward"
              size={13}
              color={COLORS.primaryDark}
            />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.shadow,
    shadowOpacity: 1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardHighlighted: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  coverWrap: { height: 120, backgroundColor: COLORS.inputBg, position: "relative" },
  coverImage: { width: "100%", height: "100%" },
  coverFallbackCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FBE4EA",
  },
  coverFallbackHero: { flex: 1, alignItems: "center", justifyContent: "center" },
  categoryBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  categoryText: { color: COLORS.primaryDark, fontSize: 10, fontWeight: "700" },
  pastBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "rgba(31,26,28,0.75)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  pastText: { color: "#fff", fontSize: 10, fontWeight: "600" },
  body: { padding: 12 },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 4,
  },
  dateText: { color: COLORS.primaryDark, fontSize: 11, fontWeight: "600" },
  title: {
    color: COLORS.textMain,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 4,
  },
  venueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 10,
  },
  venueText: { color: COLORS.textMuted, fontSize: 11, flex: 1 },
  footer: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
  },
  priceLabel: { color: COLORS.textMuted, fontSize: 10, marginBottom: 1 },
  priceValue: { color: COLORS.textMain, fontSize: 13, fontWeight: "700" },
  priceFallback: { color: COLORS.textMuted, fontSize: 11 },
  detailRow: { flexDirection: "row", alignItems: "center" },
  detailText: { color: COLORS.primaryDark, fontSize: 11, fontWeight: "600" },
});