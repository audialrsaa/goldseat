// src/app/(tabs)/index.tsx
import { useRef, useEffect, useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
  Image,
  Animated,
  Dimensions,
  Modal,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect, type Href } from "expo-router";

import { fetchCategories, fetchEvents } from "../../lib/eventService";
import {
  fetchNotificationsPage,
  formatNotificationTime,
  markNotificationAsRead,
  resolveMobileNotificationHref,
  subscribeUnreadCount,
  type BackendNotification,
} from "../../lib/notificationService";
import { fetchMyProfile } from "../../lib/userService";

const COLORS = {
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
  whiteAlpha: "rgba(255,255,255,0.9)",
  shadow: "rgba(0,0,0,0.05)",
  border: "#EFEAEB",
  overlay: "rgba(0,0,0,0.5)",
};

const { width: SCREEN_WIDTH } = Dimensions.get("window");

function AnimatedPressable({ children, style, onPress, scaleTo = 0.96 }: any) {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() =>
        Animated.spring(scale, {
          toValue: scaleTo,
          useNativeDriver: true,
          speed: 50,
          bounciness: 6,
        }).start()
      }
      onPressOut={() =>
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          speed: 30,
          bounciness: 8,
        }).start()
      }
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
}

function isPastEvent(ev: any) {
  const v = new Date(ev?.event_date).getTime();
  if (Number.isNaN(v)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return v < today.getTime();
}

function formatEventDate(dateStr?: string) {
  if (!dateStr) return "Tanggal segera diumumkan";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getVenue(ev: any) {
  const v = ev?.venue;
  return (typeof v === "string" ? v : v?.name) || "Venue segera diumumkan";
}

function formatPrice(price: any) {
  if (price == null) return null;
  if (typeof price === "string" && price.toLowerCase().startsWith("rp")) {
    return price;
  }
  const n = Number(price);
  if (Number.isNaN(n)) return null;
  return "Rp" + n.toLocaleString("id-ID");
}

function resolveEventImage(ev: any) {
  if (!ev) return "";
  return (
    ev.image ||
    ev.banner ||
    ev.image_url ||
    ev.poster ||
    ev.thumbnail ||
    ev.cover ||
    ev.photo ||
    ""
  );
}

// ★ Sort: upcoming dulu (terdekat), selesai di belakang (terbaru)
function sortEvents(list: any[]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const time = (e: any) => {
    const v = new Date(e.event_date).getTime();
    return Number.isNaN(v) ? null : v;
  };
  const upcoming: any[] = [];
  const past: any[] = [];
  const unknown: any[] = [];
  list.forEach((e) => {
    const v = time(e);
    if (v === null) unknown.push(e);
    else if (v >= today.getTime()) upcoming.push(e);
    else past.push(e);
  });
  upcoming.sort((a, b) => (time(a) as number) - (time(b) as number));
  past.sort((a, b) => (time(b) as number) - (time(a) as number));
  return [...upcoming, ...unknown, ...past];
}

export default function HomeScreen() {
  const router = useRouter();
  const [categories, setCategories] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotif, setShowNotif] = useState(false);
  const [notifications, setNotifications] = useState<BackendNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [userData, setUserData] = useState<{ avatarUrl: string | null } | null>(
    null
  );

  useEffect(() => {
    return subscribeUnreadCount(setUnreadCount);
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadData = async () => {
        setIsLoading(true);
        const [fetchedCategories, fetchedEvents, fetchedNotifPage, fetchedProfile] =
          await Promise.all([
            fetchCategories(),
            fetchEvents(),
            fetchNotificationsPage({ page: 1, perPage: 10 }).catch(() => ({
              notifications: [],
              unreadCount: 0,
              pagination: {
                page: 1,
                per_page: 10,
                total: 0,
                total_pages: 0,
              },
            })),
            fetchMyProfile(),
          ]);

        if (!active) return;

        setCategories(fetchedCategories);
        setEvents(fetchedEvents);
        setNotifications(fetchedNotifPage.notifications);
        setUnreadCount(fetchedNotifPage.unreadCount);

        if (fetchedProfile) {
          setUserData({ avatarUrl: fetchedProfile.photo || null });
        }

        setIsLoading(false);
      };

      loadData();

      return () => {
        active = false;
      };
    }, [])
  );

  const keyword = searchQuery.trim().toLowerCase();
  const isSearching = keyword.length > 0;

  const publishedEvents = useMemo(
    () =>
      sortEvents(
        events.filter(
          (e) => !e.publish_status || e.publish_status === "published"
        )
      ),
    [events]
  );

  const searchResults = useMemo(
    () =>
      publishedEvents.filter(
        (ev) =>
          (ev.title || "").toLowerCase().includes(keyword) ||
          (getVenue(ev) || "").toLowerCase().includes(keyword) ||
          (ev.category_name || "").toLowerCase().includes(keyword)
      ),
    [keyword, publishedEvents]
  );

  // Featured = event upcoming terdekat, fallback ke event pertama
  const featured = useMemo(() => {
    if (isSearching || publishedEvents.length === 0) return null;
    const upcoming = publishedEvents.find((ev) => !isPastEvent(ev));
    return upcoming || publishedEvents[0];
  }, [publishedEvents, isSearching]);

  const gridEvents = useMemo(() => {
    if (isSearching) return searchResults;
    return publishedEvents.filter((ev) => ev.id !== featured?.id);
  }, [isSearching, searchResults, publishedEvents, featured]);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        speed: 14,
        bounciness: 6,
      }),
    ]).start();
  }, []);

  if (isLoading) {
    return (
      <View
        style={[
          styles.container,
          { justifyContent: "center", alignItems: "center" },
        ]}
      >
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 12, color: COLORS.textMuted }}>
          Memuat data...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View
          style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.searchContainer}>
              <Ionicons
                name="search-outline"
                size={20}
                color={COLORS.primary}
                style={styles.searchIcon}
              />
              <TextInput
                style={styles.searchInput}
                placeholder="Cari konser, artis, atau venue"
                placeholderTextColor={COLORS.textMuted}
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
            <View style={styles.headerRight}>
              <AnimatedPressable
                style={styles.iconButton}
                scaleTo={0.88}
                onPress={() => setShowNotif(true)}
              >
                <Ionicons
                  name="notifications-outline"
                  size={22}
                  color={COLORS.textMain}
                />
                {unreadCount > 0 && <View style={styles.notifBadge} />}
              </AnimatedPressable>

              <AnimatedPressable
                style={styles.avatar}
                scaleTo={0.9}
                onPress={() => router.push("/(tabs)/profile" as Href)}
              >
                {userData?.avatarUrl ? (
                  <Image
                    source={{ uri: userData.avatarUrl }}
                    style={styles.avatarImage}
                  />
                ) : (
                  <Image
                    source={{ uri: "https://i.pravatar.cc/150?img=1" }}
                    style={styles.avatarImage}
                  />
                )}
              </AnimatedPressable>
            </View>
          </View>

          {/* Featured Event */}
          {!isSearching && featured && (
            <AnimatedPressable
              style={styles.featuredWrap}
              scaleTo={0.98}
              onPress={() => router.push(`/events/${featured.id}` as Href)}
            >
              <View style={styles.featuredImageWrap}>
                <Image
                  source={{ uri: resolveEventImage(featured) || undefined }}
                  style={styles.featuredImage}
                  resizeMode="cover"
                />
                <LinearGradient
                  colors={[
                    "rgba(0,0,0,0.75)",
                    "rgba(0,0,0,0.15)",
                    "rgba(0,0,0,0.55)",
                  ]}
                  style={styles.featuredOverlay}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                />
                <View style={styles.featuredContent}>
                  <View style={styles.featuredBadges}>
                    <Text style={styles.featuredBadgeText}>Event Pilihan</Text>
                    {featured.category_name && (
                      <View style={styles.featuredCategory}>
                        <Ionicons
                          name="pricetag-outline"
                          size={10}
                          color="#fff"
                        />
                        <Text style={styles.featuredCategoryText}>
                          {featured.category_name}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.featuredTitle} numberOfLines={2}>
                    {featured.title}
                  </Text>
                  <View style={styles.featuredMetaRow}>
                    <Ionicons
                      name="calendar-outline"
                      size={12}
                      color="#fff"
                    />
                    <Text style={styles.featuredMetaText}>
                      {formatEventDate(featured.event_date)}
                    </Text>
                    <Ionicons
                      name="location-outline"
                      size={12}
                      color="#fff"
                      style={{ marginLeft: 10 }}
                    />
                    <Text style={styles.featuredMetaText} numberOfLines={1}>
                      {getVenue(featured)}
                    </Text>
                  </View>
                </View>
              </View>
            </AnimatedPressable>
          )}

          {/* Categories */}
          {!isSearching && categories.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Kategori</Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoriesScroll}
              >
                {categories.map((category) => (
                  <AnimatedPressable
                    key={category.id}
                    style={styles.categoryItem}
                    scaleTo={0.9}
                    onPress={() =>
                      router.push(`/events?categoryId=${category.id}` as Href)
                    }
                  >
                    <View style={styles.categoryIcon}>
                      <Ionicons
                        name={(category.icon as any) || "pricetag-outline"}
                        size={24}
                        color={COLORS.primary}
                      />
                    </View>
                    <Text style={styles.categoryName}>{category.name}</Text>
                  </AnimatedPressable>
                ))}
              </ScrollView>
            </>
          )}

          {/* Event list */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {isSearching ? `Hasil "${searchQuery.trim()}"` : "Jelajahi Event"}
            </Text>
            {!isSearching && (
              <TouchableOpacity onPress={() => router.push("/events" as Href)}>
                <Text style={styles.seeAll}>Lihat semua</Text>
              </TouchableOpacity>
            )}
          </View>

          {gridEvents.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons
                name="calendar-outline"
                size={40}
                color={COLORS.textLight}
              />
              <Text style={styles.emptyText}>
                {isSearching
                  ? "Event tidak ditemukan."
                  : "Belum ada event tersedia."}
              </Text>
            </View>
          ) : (
            <View style={styles.eventGrid}>
              {gridEvents.map((event) => {
                const past = isPastEvent(event);
                const price = formatPrice(event.price);
                return (
                  <AnimatedPressable
                    key={event.id}
                    style={styles.eventCard}
                    scaleTo={0.97}
                    onPress={() => router.push(`/events/${event.id}` as Href)}
                  >
                    <View style={styles.eventImage}>
                      <Image
                        source={{ uri: resolveEventImage(event) || undefined }}
                        style={{ width: "100%", height: "100%" }}
                        resizeMode="cover"
                      />

                      {event.category_name && !past && (
                        <View style={styles.eventCategoryBadge}>
                          <Ionicons
                            name="pricetag-outline"
                            size={10}
                            color={COLORS.primaryDark}
                          />
                          <Text style={styles.eventCategoryText}>
                            {event.category_name}
                          </Text>
                        </View>
                      )}

                      {past && (
                        <View style={styles.eventPastBadge}>
                          <Text style={styles.eventPastText}>Selesai</Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.eventInfo}>
                      <Text style={styles.eventTitle} numberOfLines={1}>
                        {event.title}
                      </Text>
                      <Text style={styles.eventSubtitle} numberOfLines={1}>
                        {formatEventDate(event.event_date)}
                      </Text>
                      <View style={styles.eventMeta}>
                        <Ionicons
                          name="location-outline"
                          size={12}
                          color={COLORS.textMuted}
                        />
                        <Text style={styles.eventMetaText} numberOfLines={1}>
                          {getVenue(event)}
                        </Text>
                      </View>
                      <View style={styles.eventFooter}>
                        <Text style={styles.eventPrice}>
                          {price || "Harga segera diumumkan"}
                        </Text>
                        <View style={styles.eventBookButton}>
                          <LinearGradient
                            colors={[COLORS.primary, COLORS.primaryDark]}
                            style={styles.eventBookGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                          >
                            <Ionicons
                              name="ticket-outline"
                              size={14}
                              color={COLORS.white}
                            />
                          </LinearGradient>
                        </View>
                      </View>
                    </View>
                  </AnimatedPressable>
                );
              })}
            </View>
          )}

          <View style={styles.bottomSpacer} />
        </Animated.View>
      </ScrollView>

      {/* Modal notif */}
      <Modal
        visible={showNotif}
        transparent
        animationType="fade"
        onRequestClose={() => setShowNotif(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowNotif(false)}
        >
          <Pressable
            style={styles.sheetContainer}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Notifications</Text>
              <TouchableOpacity onPress={() => setShowNotif(false)}>
                <Ionicons name="close" size={20} color={COLORS.textMain} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 400 }}>
              {notifications.length === 0 ? (
                <Text
                  style={{
                    textAlign: "center",
                    color: COLORS.textMuted,
                    paddingVertical: 20,
                  }}
                >
                  Belum ada notifikasi.
                </Text>
              ) : (
                notifications.map((notif, idx) => (
                  <TouchableOpacity
                    key={notif.id}
                    activeOpacity={0.75}
                    onPress={async () => {
                      if (!notif.is_read) {
                        try {
                          const res = await markNotificationAsRead(notif.id);
                          setNotifications((prev) =>
                            prev.map((n) =>
                              n.id === notif.id ? { ...n, is_read: true } : n
                            )
                          );
                          setUnreadCount(res.unreadCount);
                        } catch {}
                      }
                      const href = resolveMobileNotificationHref(notif);
                      setShowNotif(false);
                      if (href) {
                        router.push(href);
                      } else {
                        router.push("/(tabs)/notification" as Href);
                      }
                    }}
                    style={[
                      styles.notifItem,
                      idx === notifications.length - 1 && {
                        borderBottomWidth: 0,
                      },
                    ]}
                  >
                    <View style={styles.notifIconWrap}>
                      <Ionicons
                        name={
                          notif.type === "payment_success"
                            ? "card"
                            : notif.type === "ticket_issued"
                            ? "ticket"
                            : notif.type === "new_event"
                            ? "sparkles"
                            : "notifications"
                        }
                        size={18}
                        color={
                          notif.is_read ? COLORS.textMuted : COLORS.primary
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.notifTitle}>{notif.title}</Text>
                      <Text style={styles.notifMsg}>{notif.message}</Text>
                      <Text style={styles.notifTime}>
                        {formatNotificationTime(notif.created_at)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
            <TouchableOpacity
              onPress={() => {
                setShowNotif(false);
                router.push("/(tabs)/notification" as Href);
              }}
              style={{
                marginTop: 12,
                alignItems: "center",
                paddingVertical: 8,
              }}
            >
              <Text
                style={{
                  color: COLORS.primaryDark,
                  fontWeight: "700",
                  fontSize: 13,
                }}
              >
                Lihat Semua Notifikasi
              </Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scrollContent: { paddingBottom: 20 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 15,
    gap: 12,
  },
  searchContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    shadowColor: COLORS.shadow,
    shadowOpacity: 1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  searchIcon: { marginRight: 10 },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    color: COLORS.textMain,
    fontSize: 14,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },

  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: COLORS.shadow,
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  notifBadge: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.primary,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  avatarImage: { width: "100%", height: "100%" },

  // featured
  featuredWrap: { marginHorizontal: 20, marginBottom: 22 },
  featuredImageWrap: {
    borderRadius: 20,
    overflow: "hidden",
    height: 170,
    backgroundColor: "#1F1A1C",
  },
  featuredImage: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    height: "100%",
  },
  featuredOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  featuredContent: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
  },
  featuredBadges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  featuredBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  featuredCategory: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 8,
    borderLeftWidth: 1,
    borderLeftColor: "rgba(255,255,255,0.5)",
  },
  featuredCategoryText: { color: "#fff", fontSize: 11, fontWeight: "500" },
  featuredTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 6,
  },
  featuredMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  featuredMetaText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 12,
    marginLeft: 4,
    maxWidth: 160,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  sectionTitle: {
    color: COLORS.textMain,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  seeAll: { color: COLORS.primary, fontSize: 12, fontWeight: "600" },

  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 30,
    paddingHorizontal: 20,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 14,
    marginTop: 10,
    textAlign: "center",
  },

  categoriesScroll: { paddingHorizontal: 20, gap: 12, marginBottom: 24 },
  categoryItem: { alignItems: "center", gap: 6 },
  categoryIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.shadow,
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  categoryName: { color: COLORS.textMuted, fontSize: 11, fontWeight: "500" },

  eventGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  eventCard: {
    width: (SCREEN_WIDTH - 40 - 14) / 2,
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
    shadowColor: COLORS.shadow,
    shadowOpacity: 1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  eventImage: {
    height: 120,
    backgroundColor: COLORS.inputBg,
    position: "relative",
  },
  eventCategoryBadge: {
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
  eventCategoryText: {
    color: COLORS.primaryDark,
    fontSize: 10,
    fontWeight: "700",
  },
  eventPastBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "rgba(31,26,28,0.75)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  eventPastText: { color: "#fff", fontSize: 10, fontWeight: "600" },
  eventInfo: { padding: 12 },
  eventTitle: {
    color: COLORS.textMain,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 2,
  },
  eventSubtitle: { color: COLORS.textMuted, fontSize: 11, marginBottom: 6 },
  eventMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 8,
  },
  eventMetaText: { color: COLORS.textLight, fontSize: 10, flex: 1 },
  eventFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  eventPrice: { color: COLORS.primary, fontSize: 12, fontWeight: "700" },
  eventBookButton: { borderRadius: 8, overflow: "hidden" },
  eventBookGradient: {
    padding: 6,
    alignItems: "center",
    justifyContent: "center",
  },

  bottomSpacer: { height: 20 },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: "flex-end",
  },
  sheetContainer: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sheetTitle: { fontSize: 17, fontWeight: "700", color: COLORS.textMain },
  notifItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  notifIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textMain,
    marginBottom: 2,
  },
  notifMsg: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 4,
    lineHeight: 18,
  },
  notifTime: {
    fontSize: 10,
    color: COLORS.textLight,
    fontWeight: "500",
  },
});