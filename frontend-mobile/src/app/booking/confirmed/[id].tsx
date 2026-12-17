// src/app/booking/confirmed/[id].tsx
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useLocalSearchParams, useNavigation, useRouter, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "../../../constants/booking-colors";
import { formatRupiah, formatEventDate } from "../../../lib/format";
import { getOrderSummary, type OrderSummary } from "../../../lib/orderService";

const CONFETTI_ITEMS = Array.from({ length: 32 }).map((_, i) => ({
  id: i,
  left: Math.random() * 92 + 4,
  startTop: Math.random() * -60 - 10,
  color: [COLORS.primary, COLORS.primaryDark, COLORS.primaryLight, COLORS.gold, COLORS.goldLight][i % 5],
  size: Math.floor(Math.random() * 5) + 6,
  isCircle: i % 3 === 0,
  rotateDeg: `${Math.floor(Math.random() * 360)}deg`,
  targetY: Math.random() * 180 + 120,
}));

function Confetti() {
  const anims = useRef(CONFETTI_ITEMS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    Animated.parallel(
      anims.map((val, i) =>
        Animated.sequence([
          Animated.delay((i % 10) * 40),
          Animated.timing(val, {
            toValue: 1,
            duration: 1200 + (i % 5) * 150,
            useNativeDriver: true,
          }),
        ])
      )
    ).start();
  }, [anims]);

  return (
    <View style={[styles.confettiWrap, { pointerEvents: "none" }]}>
      {CONFETTI_ITEMS.map((item, i) => (
        <Animated.View
          key={item.id}
          style={[
            styles.confettiPiece,
            {
              left: `${item.left}%`,
              width: item.size,
              height: item.isCircle ? item.size : item.size * 1.4,
              borderRadius: item.isCircle ? item.size / 2 : 2,
              backgroundColor: item.color,
              opacity: anims[i].interpolate({
                inputRange: [0, 0.8, 1],
                outputRange: [0, 1, 0],
              }),
              transform: [
                {
                  translateY: anims[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: [item.startTop, item.targetY],
                  }),
                },
                {
                  rotate: anims[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", item.rotateDeg],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

export default function BookingConfirmedScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = Number(Array.isArray(id) ? id[0] : id);
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const checkScale = useRef(new Animated.Value(0)).current;
  const handleBack = () => {
    if (navigation.canGoBack()) router.back();
    else router.replace(`/orders/${orderId}` as Href);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getOrderSummary(orderId);
        if (cancelled) return;

        if (data.order.status === "pending") {
          router.replace(`/booking/payment/${orderId}` as Href);
        } else if (data.order.status !== "paid") {
          router.replace(`/booking/not-confirmed/${orderId}` as Href);
        } else {
          setSummary(data);
        }
      } catch (e: any) {
        if (!cancelled) setError(e.message ?? "Gagal memuat pesanan");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  useEffect(() => {
    if (!summary) return;
    Animated.spring(checkScale, {
      toValue: 1,
      useNativeDriver: true,
      friction: 4,
      delay: 150,
    }).start();
  }, [summary]);

  if (error) {
    return (
      <View style={[styles.screen, styles.center]}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <Ionicons name="arrow-back" size={17} color={COLORS.textMain} />
          <Text style={styles.backButtonText}>Detail Pesanan</Text>
        </TouchableOpacity>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity
          onPress={() => router.replace("/(tabs)" as Href)}
          style={{ marginTop: 16 }}
        >
          <Text style={styles.linkText}>Ke Beranda</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!summary) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const { order, event, lines } = summary;
  const totalTickets = lines.reduce((sum, l) => sum + l.item.qty, 0);
  const categoryText = lines
    .map((l) => `${l.categoryName} (${l.item.qty}x)`)
    .join(", ");

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 140 }}
      >
        <View style={[styles.heroArea, { paddingTop: Platform.OS === "ios" ? 54 : 42 }]}>
          <Confetti />
          <TouchableOpacity style={styles.backButton} onPress={handleBack}>
            <Ionicons name="arrow-back" size={17} color={COLORS.textMain} />
            <Text style={styles.backButtonText}>Detail Pesanan</Text>
          </TouchableOpacity>

          <Animated.View style={[styles.checkCircle, { transform: [{ scale: checkScale }] }]}>
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              style={styles.checkCircleGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Ionicons name="checkmark" size={38} color={COLORS.white} />
            </LinearGradient>
          </Animated.View>

          <Text style={styles.title}>Pembayaran Berhasil!</Text>
          <Text style={styles.subtitle}>
            {totalTickets} tiket sudah diterbitkan dan bisa dilihat di menu Tiket Saya.
          </Text>
        </View>

        <View style={styles.content}>
          {event && (
            <View style={styles.eventCard}>
              <LinearGradient
                colors={[COLORS.primary, COLORS.primaryDark]}
                style={styles.eventThumb}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="ticket" size={24} color={COLORS.white} />
              </LinearGradient>
              <View style={{ flex: 1 }}>
                <Text style={styles.eventTitle}>{event.title}</Text>
                <Text style={styles.eventDate}>
                  {formatEventDate(event.event_date, event.start_time)}
                </Text>
              </View>
            </View>
          )}

          <View style={styles.detailsCard}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>No. Pesanan</Text>
              <Text style={styles.detailValue}>{order.order_number}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Tiket</Text>
              <Text style={[styles.detailValue, { flex: 1, textAlign: "right", marginLeft: 16 }]}>
                {categoryText}
              </Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.detailRow}>
              <Text style={styles.detailLabelStrong}>Total Bayar</Text>
              <Text style={styles.detailValueStrong}>{formatRupiah(order.total)}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
        <TouchableOpacity
          style={styles.secondaryBtn}
          activeOpacity={0.8}
          onPress={() => router.replace("/(tabs)" as Href)}
        >
          <Text style={styles.secondaryBtnText}>Ke Beranda</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.primaryBtn}
          activeOpacity={0.85}
          onPress={() => router.replace("/(tabs)/my-tickets" as Href)}
        >
          <LinearGradient
            colors={[COLORS.primary, COLORS.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.primaryBtnGradient}
          >
            <Text style={styles.primaryBtnText}>Lihat Tiket</Text>
            <Ionicons name="ticket-outline" size={18} color={COLORS.white} />
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  center: { alignItems: "center", justifyContent: "center" },
  heroArea: {
    alignItems: "center",
    paddingHorizontal: 28,
    paddingBottom: 20,
    overflow: "hidden",
    position: "relative",
  },
  confettiWrap: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10,
  },
  confettiPiece: { position: "absolute" },
  backButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 8,
  },
  backButtonText: { color: COLORS.textMain, fontSize: 13, fontWeight: "700" },
  checkCircle: { marginTop: 24, marginBottom: 16 },
  checkCircleGradient: {
    width: 76,
    height: 76,
    borderRadius: 38,
    justifyContent: "center",
    alignItems: "center",
    elevation: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111111",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textMain,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 310,
  },
  content: { paddingHorizontal: 20, paddingTop: 12 },
  eventCard: {
    flexDirection: "row",
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 14,
    alignItems: "center",
    gap: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  eventThumb: {
    width: 52,
    height: 64,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  eventTitle: { fontSize: 15, fontWeight: "800", color: COLORS.textMain, marginBottom: 4 },
  eventDate: { fontSize: 12, color: "#111111", fontWeight: "500" },
  detailsCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 2,
  },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 10 },
  detailLabel: { fontSize: 13, color: "#111111", fontWeight: "500" },
  detailValue: { fontSize: 13, color: COLORS.textMain, fontWeight: "700" },
  detailLabelStrong: { fontSize: 14, color: COLORS.textMain, fontWeight: "700" },
  detailValueStrong: { fontSize: 16, color: COLORS.primaryDark, fontWeight: "800" },
  errorText: { color: COLORS.textMain, fontSize: 14 },
  linkText: { color: COLORS.primaryDark, fontWeight: "700" },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: COLORS.cardBg,
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 12,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.cardBg,
  },
  secondaryBtnText: { color: COLORS.primaryDark, fontWeight: "700", fontSize: 14 },
  primaryBtn: { flex: 1.3, borderRadius: 16, overflow: "hidden" },
  primaryBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  primaryBtnText: { color: COLORS.white, fontSize: 14, fontWeight: "700" },
});