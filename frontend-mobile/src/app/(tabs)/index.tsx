// src/app/(tabs)/index.tsx
import { useRef, useEffect, useState, useMemo, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Pressable,
  TextInput, Image, Animated, Dimensions, Modal, ActivityIndicator,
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
import { fetchMyProfile } from "../../lib/userService"; // 👈 Tambahan Import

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
const HERO_ITEM_WIDTH = SCREEN_WIDTH - 60;
const HERO_GAP = 12;
const HERO_SNAP = HERO_ITEM_WIDTH + HERO_GAP;
const AUTOPLAY_INTERVAL = 3500;

const HERO_BANNERS = [
  { id: "1", image: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=800&h=400&fit=crop", badge: "Featured", badgeIcon: "sparkles" as const, title: "Find your favorite idols", subtitle: "and secure your seat today" },
  { id: "2", image: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=800&h=400&fit=crop", badge: "Trending", badgeIcon: "flame" as const, title: "Concerts near you", subtitle: "don't miss the hottest shows" },
  { id: "3", image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=800&h=400&fit=crop", badge: "Limited", badgeIcon: "flash" as const, title: "Early bird tickets", subtitle: "grab discounted seats now" },
];

function AnimatedPressable({ children, style, onPress, scaleTo = 0.96 }: any) {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable onPress={onPress} onPressIn={() => Animated.spring(scale, { toValue: scaleTo, useNativeDriver: true, speed: 50, bounciness: 6 }).start()} onPressOut={() => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start()}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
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
  
  // 👈 State untuk data user
  const [userData, setUserData] = useState<{ avatarUrl: string | null } | null>(null);

  useEffect(() => {
    return subscribeUnreadCount(setUnreadCount);
  }, []);

  // 👈 Gunakan useFocusEffect agar avatar terupdate saat pindah tab
  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadData = async () => {
        setIsLoading(true);
        // Tambahkan fetchMyProfile ke dalam Promise.all
        const [fetchedCategories, fetchedEvents, fetchedNotifPage, fetchedProfile] = await Promise.all([
          fetchCategories(), 
          fetchEvents(), 
          fetchNotificationsPage({ page: 1, perPage: 10 }).catch(() => ({
            notifications: [],
            unreadCount: 0,
            pagination: { page: 1, per_page: 10, total: 0, total_pages: 0 },
          })),
          fetchMyProfile() 
        ]);

        if (!active) return;

        setCategories(fetchedCategories); 
        setEvents(fetchedEvents); 
        setNotifications(fetchedNotifPage.notifications);
        setUnreadCount(fetchedNotifPage.unreadCount);
        
        // 👈 Set data user dari backend
        if (fetchedProfile) {
          setUserData({ avatarUrl: fetchedProfile.photo || null });
        }
        
        setIsLoading(false);
      };

      loadData();

      return () => { active = false; };
    }, [])
  );

  const filteredUpcoming = useMemo(() => events.filter(e => e.title.toLowerCase().includes(searchQuery.toLowerCase()) || e.venue.toLowerCase().includes(searchQuery.toLowerCase())), [searchQuery, events]);
  const filteredRecommended = useMemo(() => filteredUpcoming, [filteredUpcoming]);

  const scrollX = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;
  const heroListRef = useRef<Animated.FlatList<any>>(null);
  const currentIndex = useRef(0);
  const isUserInteracting = useRef(false);
  const autoplayTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopAutoplay = () => { if (autoplayTimer.current) clearInterval(autoplayTimer.current); };
  const startAutoplay = () => {
    stopAutoplay();
    autoplayTimer.current = setInterval(() => {
      if (isUserInteracting.current) return;
      const nextIndex = (currentIndex.current + 1) % HERO_BANNERS.length;
      currentIndex.current = nextIndex;
      heroListRef.current?.scrollToOffset({ offset: nextIndex * HERO_SNAP, animated: true });
    }, AUTOPLAY_INTERVAL);
  };

  useEffect(() => {
    startAutoplay();
    Animated.parallel([Animated.timing(fadeAnim, { toValue: 1, duration: 450, useNativeDriver: true }), Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, speed: 14, bounciness: 6 })]).start();
    return () => stopAutoplay();
  }, []);

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 12, color: COLORS.textMuted }}>Memuat data...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          
          <View style={styles.header}>
            <View style={styles.searchContainer}>
              <Ionicons name="search-outline" size={20} color={COLORS.primary} style={styles.searchIcon} />
              <TextInput style={styles.searchInput} placeholder="Search events..." placeholderTextColor={COLORS.textMuted} value={searchQuery} onChangeText={setSearchQuery} />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery("")}><Ionicons name="close-circle" size={18} color={COLORS.textMuted} /></TouchableOpacity>
              )}
            </View>
            <View style={styles.headerRight}>
              <AnimatedPressable style={styles.iconButton} scaleTo={0.88} onPress={() => setShowNotif(true)}>
                <Ionicons name="notifications-outline" size={22} color={COLORS.textMain} />
                {unreadCount > 0 && <View style={styles.notifBadge} />}
              </AnimatedPressable>
              
              {/* 👈 Bagian Avatar yang sudah diupdate */}
              <AnimatedPressable style={styles.avatar} scaleTo={0.9} onPress={() => router.push("/(tabs)/profile" as Href)}>
                {userData?.avatarUrl ? (
                  <Image source={{ uri: userData.avatarUrl }} style={styles.avatarImage} />
                ) : (
                  <Image source={{ uri: "https://i.pravatar.cc/150?img=1" }} style={styles.avatarImage} />
                )}
              </AnimatedPressable>

            </View>
          </View>

          {searchQuery.length === 0 && (
            <>
              <Animated.FlatList
                ref={heroListRef} data={HERO_BANNERS} keyExtractor={(item) => item.id} horizontal snapToInterval={HERO_SNAP} decelerationRate="fast" snapToAlignment="start" bounces={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingRight: 20 - HERO_GAP }} onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false })} scrollEventThrottle={16} onScrollBeginDrag={() => { isUserInteracting.current = true; stopAutoplay(); }} onMomentumScrollEnd={(e) => { const offsetX = e.nativeEvent.contentOffset.x; const newIndex = Math.round(offsetX / HERO_SNAP); currentIndex.current = Math.max(0, Math.min(newIndex, HERO_BANNERS.length - 1)); isUserInteracting.current = false; startAutoplay(); }}
                renderItem={({ item }) => (
                  <View style={[styles.heroBanner, { width: HERO_ITEM_WIDTH, marginRight: HERO_GAP }]}>
                    <Image source={{ uri: item.image }} style={styles.heroImage} />
                    <LinearGradient colors={["rgba(90,46,59,0.6)", "rgba(241,145,172,0.4)", "rgba(194,96,122,0.6)"]} style={styles.heroOverlay} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
                    <View style={styles.heroContent}>
                      <View style={styles.heroBadge}>
                        <Ionicons name={item.badgeIcon} size={14} color={COLORS.primary} />
                        <Text style={styles.heroBadgeText}>{item.badge}</Text>
                      </View>
                      <Text style={styles.heroTitle}>{item.title}</Text>
                      <Text style={styles.heroSubtitle}>{item.subtitle}</Text>
                    </View>
                  </View>
                )}
              />
              <View style={styles.dotsContainer}>
                {HERO_BANNERS.map((_, i) => {
                  const inputRange = [(i - 1) * HERO_SNAP, i * HERO_SNAP, (i + 1) * HERO_SNAP];
                  const dotWidth = scrollX.interpolate({ inputRange, outputRange: [8, 20, 8], extrapolate: "clamp" });
                  const dotOpacity = scrollX.interpolate({ inputRange, outputRange: [0.4, 1, 0.4], extrapolate: "clamp" });
                  return <Animated.View key={i} style={[styles.dot, { width: dotWidth, opacity: dotOpacity }]} />;
                })}
              </View>
            </>
          )}

          {searchQuery.length === 0 && (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Categories</Text>
                <TouchableOpacity onPress={() => router.push("/categories" as Href)}><Text style={styles.seeAll}>See All</Text></TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoriesScroll}>
                {categories.length === 0 ? (
                  <Text style={{color: COLORS.textMuted, paddingHorizontal: 20}}>Belum ada kategori.</Text>
                ) : (
                  categories.map((category) => (
                    <AnimatedPressable key={category.id} style={styles.categoryItem} scaleTo={0.9} onPress={() => router.push(`/categories/${category.id}` as Href)}>
                      <View style={styles.categoryIcon}>
                        <Ionicons name={category.icon as any} size={24} color={COLORS.primary} />
                      </View>
                      <Text style={styles.categoryName}>{category.name}</Text>
                    </AnimatedPressable>
                  ))
                )}
              </ScrollView>
            </>
          )}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{searchQuery ? "Search Results" : "Upcoming Events"}</Text>
            {!searchQuery && (
              <TouchableOpacity onPress={() => router.push("/events/upcoming" as Href)}><Text style={styles.seeAll}>See All</Text></TouchableOpacity>
            )}
          </View>
          
          {filteredUpcoming.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={40} color={COLORS.textLight} />
              <Text style={styles.emptyText}>No events found.</Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.eventsScroll}>
              {filteredUpcoming.map((event) => (
                <AnimatedPressable key={event.id} style={styles.eventCard} scaleTo={0.96} onPress={() => router.push(`/concert/${event.id}` as Href)}>
                  <View style={styles.eventImage}>
                    <Image source={{ uri: event.image }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                    <View style={styles.eventDateBadge}>
                      <Text style={styles.eventDateText}>{event.date.split(' ')[1]}</Text>
                      <Text style={styles.eventDateNumber}>{event.date.split(' ')[0]}</Text>
                    </View>
                  </View>
                  <View style={styles.eventInfo}>
                    <Text style={styles.eventTitle} numberOfLines={1}>{event.title}</Text>
                    <Text style={styles.eventSubtitle} numberOfLines={1}>{event.subtitle}</Text>
                    <View style={styles.eventMeta}>
                      <Ionicons name="location-outline" size={12} color={COLORS.textMuted} />
                      <Text style={styles.eventMetaText} numberOfLines={1}>{event.venue}</Text>
                    </View>
                    <View style={styles.eventFooter}>
                      <Text style={styles.eventPrice}>{event.price}</Text>
                      <AnimatedPressable style={styles.eventBookButton} scaleTo={0.85} onPress={() => router.push(`/booking/${event.id}` as Href)}>
                        <LinearGradient colors={[COLORS.primary, COLORS.primaryDark]} style={styles.eventBookGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                          <Ionicons name="ticket-outline" size={14} color={COLORS.white} />
                        </LinearGradient>
                      </AnimatedPressable>
                    </View>
                  </View>
                </AnimatedPressable>
              ))}
            </ScrollView>
          )}

          {searchQuery.length === 0 && (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Recommended for You</Text>
                <TouchableOpacity onPress={() => router.push("/events/recommended" as Href)}><Text style={styles.seeAll}>See All</Text></TouchableOpacity>
              </View>
              {filteredRecommended.map((event) => (
                <AnimatedPressable key={event.id} style={styles.recommendedCard} scaleTo={0.97} onPress={() => router.push(`/concert/${event.id}` as Href)}>
                  <View style={styles.recommendedImage}>
                    <Image source={{ uri: event.image }} style={{ width: "100%", height: "100%", borderRadius: 12 }} resizeMode="cover" />
                  </View>
                  <View style={styles.recommendedInfo}>
                    <Text style={styles.recommendedTitle} numberOfLines={1}>{event.title}</Text>
                    <Text style={styles.recommendedSubtitle} numberOfLines={1}>{event.subtitle}</Text>
                    <View style={styles.recommendedMeta}>
                      <Ionicons name="calendar-outline" size={12} color={COLORS.textMuted} />
                      <Text style={styles.recommendedMetaText}>{event.date}</Text>
                      <Ionicons name="location-outline" size={12} color={COLORS.textMuted} style={styles.recommendedMetaIcon} />
                      <Text style={styles.recommendedMetaText} numberOfLines={1}>{event.venue}</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={COLORS.textMuted} />
                </AnimatedPressable>
              ))}
            </>
          )}

          <View style={styles.bottomSpacer} />
        </Animated.View>
      </ScrollView>

      <Modal visible={showNotif} transparent animationType="fade" onRequestClose={() => setShowNotif(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowNotif(false)}>
          <Pressable style={styles.sheetContainer} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Notifications</Text>
              <TouchableOpacity onPress={() => setShowNotif(false)}><Ionicons name="close" size={20} color={COLORS.textMain} /></TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 400 }}>
              {notifications.length === 0 ? (
                <Text style={{ textAlign: "center", color: COLORS.textMuted, paddingVertical: 20 }}>Belum ada notifikasi.</Text>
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
                    style={[styles.notifItem, idx === notifications.length - 1 && { borderBottomWidth: 0 }]}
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
                        color={notif.is_read ? COLORS.textMuted : COLORS.primary}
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
              style={{ marginTop: 12, alignItems: "center", paddingVertical: 8 }}
            >
              <Text style={{ color: COLORS.primaryDark, fontWeight: "700", fontSize: 13 }}>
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
  
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 20, paddingBottom: 15, gap: 12 },
  searchContainer: { flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: COLORS.cardBg, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 16, shadowColor: COLORS.shadow, shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  searchIcon: { marginRight: 10 },
  searchInput: { flex: 1, paddingVertical: 12, color: COLORS.textMain, fontSize: 14 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  
  iconButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.cardBg, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center", shadowColor: COLORS.shadow, shadowOpacity: 1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  notifBadge: { position: "absolute", top: 9, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary, borderWidth: 2, borderColor: COLORS.white },
  avatar: { width: 42, height: 42, borderRadius: 21, overflow: "hidden", borderWidth: 2, borderColor: COLORS.primary }, 
  avatarImage: { width: "100%", height: "100%" },
  
  heroBanner: { borderRadius: 20, overflow: "hidden", height: 160, position: "relative", marginTop: 10 },
  heroImage: { position: "absolute", width: "100%", height: "100%", resizeMode: "cover" },
  heroOverlay: { position: "absolute", width: "100%", height: "100%" },
  heroContent: { flex: 1, zIndex: 1, padding: 24, justifyContent: "center" },
  heroBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: COLORS.white, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginBottom: 10 },
  heroBadgeText: { color: COLORS.primary, fontSize: 10, fontWeight: "600", letterSpacing: 0.5 },
  heroTitle: { color: COLORS.white, fontSize: 20, fontWeight: "700", letterSpacing: -0.3, marginBottom: 2 },
  heroSubtitle: { color: COLORS.whiteAlpha, fontSize: 14, fontWeight: "400", marginBottom: 14, opacity: 0.95 },
  dotsContainer: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 12, marginBottom: 24 },
  dot: { height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, marginBottom: 14 },
  sectionTitle: { color: COLORS.textMain, fontSize: 17, fontWeight: "700", letterSpacing: -0.3 },
  seeAll: { color: COLORS.primary, fontSize: 12, fontWeight: "600" },
  emptyState: { alignItems: "center", justifyContent: "center", paddingVertical: 30, paddingHorizontal: 20 },
  emptyText: { color: COLORS.textMuted, fontSize: 14, marginTop: 10, textAlign: "center" },
  categoriesScroll: { paddingHorizontal: 20, gap: 12, marginBottom: 24 },
  categoryItem: { alignItems: "center", gap: 6 },
  categoryIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: COLORS.iconBg, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: COLORS.border, shadowColor: COLORS.shadow, shadowOpacity: 1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 }, 
  categoryName: { color: COLORS.textMuted, fontSize: 11, fontWeight: "500" },
  eventsScroll: { paddingHorizontal: 20, gap: 14, marginBottom: 24 },
  eventCard: { width: 220, backgroundColor: COLORS.cardBg, borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: COLORS.border, shadowColor: COLORS.shadow, shadowOpacity: 1, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  eventImage: { height: 120, backgroundColor: COLORS.inputBg, alignItems: "center", justifyContent: "center", position: "relative" },
  eventDateBadge: { position: "absolute", top: 10, left: 10, backgroundColor: COLORS.white, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, alignItems: "center", shadowColor: COLORS.shadow, shadowOpacity: 1, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  eventDateText: { color: COLORS.textMuted, fontSize: 8, fontWeight: "600", textTransform: "uppercase" },
  eventDateNumber: { color: COLORS.textMain, fontSize: 14, fontWeight: "700" },
  eventInfo: { padding: 12 },
  eventTitle: { color: COLORS.textMain, fontSize: 14, fontWeight: "700", marginBottom: 2 },
  eventSubtitle: { color: COLORS.textMuted, fontSize: 11, marginBottom: 6 },
  eventMeta: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  eventMetaText: { color: COLORS.textLight, fontSize: 10, flex: 1 },
  eventFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eventPrice: { color: COLORS.primary, fontSize: 12, fontWeight: "700" },
  eventBookButton: { borderRadius: 8, overflow: "hidden" },
  eventBookGradient: { padding: 6, alignItems: "center", justifyContent: "center" },
  recommendedCard: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.cardBg, marginHorizontal: 20, marginBottom: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, shadowColor: COLORS.shadow, shadowOpacity: 1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  recommendedImage: { width: 56, height: 56, borderRadius: 12, backgroundColor: COLORS.inputBg, alignItems: "center", justifyContent: "center", marginRight: 12 },
  recommendedInfo: { flex: 1 },
  recommendedTitle: { color: COLORS.textMain, fontSize: 14, fontWeight: "700" },
  recommendedSubtitle: { color: COLORS.textMuted, fontSize: 11, marginBottom: 2 },
  recommendedMeta: { flexDirection: "row", alignItems: "center" },
  recommendedMetaText: { color: COLORS.textLight, fontSize: 10, marginLeft: 2 },
  recommendedMetaIcon: { marginLeft: 8 },
  bottomSpacer: { height: 20 },
  modalOverlay: { flex: 1, backgroundColor: COLORS.overlay, justifyContent: "flex-end" },
  sheetContainer: { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: "center", marginBottom: 14 },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  sheetTitle: { fontSize: 17, fontWeight: "700", color: COLORS.textMain },
  notifItem: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.border, gap: 12 },
  notifIconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.inputBg, alignItems: "center", justifyContent: "center" },
  notifTitle: { fontSize: 14, fontWeight: "700", color: COLORS.textMain, marginBottom: 2 },
  notifMsg: { fontSize: 12, color: COLORS.textMuted, marginBottom: 4, lineHeight: 18 },
  notifTime: { fontSize: 10, color: COLORS.textLight, fontWeight: "500" },
});