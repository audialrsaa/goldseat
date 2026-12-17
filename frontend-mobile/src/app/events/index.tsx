// src/app/user/events/index.tsx
import { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import EventCard from "../../components/user/EventCard";
import { fetchEvents } from "../../lib/eventService";
import {
  formatEventDate,
  getVenueName,
  sortEvents,
  isPastEvent,
} from "../../lib/event-utils";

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

export default function UserEventsScreen() {
  const router = useRouter();
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const loadEvents = useCallback(async () => {
    setError("");
    try {
      const list = await fetchEvents();
      const published = (Array.isArray(list) ? list : []).filter(
        (e: any) => !e.publish_status || e.publish_status === "published"
      );
      setEvents(sortEvents(published));
    } catch (err: any) {
      setError(err?.message || "Gagal memuat daftar event.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadEvents();
    }, [loadEvents])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadEvents();
  };

  const keyword = searchQuery.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!keyword) return events;
    return events.filter(
      (ev: any) =>
        (ev.title || "").toLowerCase().includes(keyword) ||
        (getVenueName(ev) || "").toLowerCase().includes(keyword) ||
        (ev.category_name || "").toLowerCase().includes(keyword)
    );
  }, [keyword, events]);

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
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Semua Event</Text>
            <Text style={styles.subtitle}>
              {loading
                ? "Memuat event..."
                : keyword
                ? `${filtered.length} hasil ditemukan`
                : `${events.length} event tersedia`}
            </Text>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Ionicons
              name="search-outline"
              size={18}
              color={COLORS.textLight}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Cari konser, artis, atau venue"
              placeholderTextColor={COLORS.textLight}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery("")}>
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={onRefresh}
            disabled={loading}
            activeOpacity={0.8}
          >
            <Ionicons
              name="refresh"
              size={16}
              color={COLORS.textMain}
            />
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
              Memuat event...
            </Text>
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons
              name="calendar-outline"
              size={40}
              color={COLORS.textLight}
            />
            <Text style={styles.emptyTitle}>
              {keyword ? "Event tidak ditemukan" : "Belum ada event tersedia"}
            </Text>
            <Text style={styles.emptyDesc}>
              {keyword ? "Coba kata kunci lain." : "Cek lagi nanti ya."}
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {filtered.map((ev: any) => (
              <View key={ev.id} style={styles.gridItem}>
                <EventCard ev={ev} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { paddingBottom: 24 },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    flexDirection: "row",
    alignItems: "center",
  },
  title: { fontSize: 20, fontWeight: "800", color: COLORS.textMain },
  subtitle: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    marginTop: 14,
    marginBottom: 16,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textMain,
    paddingVertical: 4,
  },
  refreshBtn: {
    width: 42,
    height: 42,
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
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
  },
  errorText: { color: "#dc2626", fontSize: 12, flex: 1 },

  loadingWrap: { alignItems: "center", paddingVertical: 40 },
  emptyWrap: { alignItems: "center", paddingVertical: 50, paddingHorizontal: 24 },
  emptyTitle: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.textMain,
  },
  emptyDesc: { marginTop: 4, fontSize: 12, color: COLORS.textMuted },

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 16,
    justifyContent: "space-between",
  },
  gridItem: {
    width: "48.5%",
    marginBottom: 14,
  },
});