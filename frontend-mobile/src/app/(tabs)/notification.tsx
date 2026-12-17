// src/app/(tabs)/notification.tsx
import { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Animated,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter, useFocusEffect, type Href } from "expo-router";
import {
  deleteNotification,
  fetchNotificationsPage,
  formatNotificationTime,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  resolveMobileNotificationHref,
  type BackendNotification,
  type NotificationPagination,
} from "../../lib/notificationService";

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
  border: "#EFEAEB",
  shadow: "rgba(0,0,0,0.05)",
  danger: "#E11D48",
};

function AnimatedPressable({ children, style, onPress }: any) {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() =>
        Animated.spring(scale, {
          toValue: 0.97,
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

export default function NotificationScreen() {
  const router = useRouter();

  const [notifications, setNotifications] = useState<BackendNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState<NotificationPagination>({
    page: 1,
    per_page: 20,
    total: 0,
    total_pages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (opts?: { page?: number; refresh?: boolean; append?: boolean }) => {
      const targetPage = opts?.page ?? 1;
      if (opts?.refresh) setIsRefreshing(true);
      else if (opts?.append) setIsLoadingMore(true);
      else setIsLoading(true);
      setErrorMsg(null);

      try {
        const result = await fetchNotificationsPage({
          page: targetPage,
          perPage: 20,
        });

        setUnreadCount(result.unreadCount);
        setPagination(result.pagination);

        if (opts?.append) {
          setNotifications((prev) => {
            const seen = new Set(prev.map((item) => item.id));
            const next = result.notifications.filter(
              (item) => !seen.has(item.id)
            );
            return [...prev, ...next];
          });
        } else {
          setNotifications(result.notifications);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || "Gagal memuat notifikasi.");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
        setIsLoadingMore(false);
      }
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      loadNotifications({ page: 1 });
    }, [loadNotifications])
  );

  const handlePressItem = async (item: BackendNotification) => {
    if (!item.is_read) {
      try {
        const res = await markNotificationAsRead(item.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        );
        setUnreadCount(res.unreadCount);
      } catch (err: any) {
        setErrorMsg(
          err?.message || "Gagal menandai notifikasi sebagai dibaca."
        );
      }
    }

    const href = resolveMobileNotificationHref(item);
    if (href) router.push(href);
  };

  const handleMarkSingleRead = async (item: BackendNotification) => {
    if (item.is_read || busyId === item.id) return;
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const res = await markNotificationAsRead(item.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
      setUnreadCount(res.unreadCount);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menandai notifikasi sebagai dibaca.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (isMarkingAll || unreadCount === 0) return;
    setIsMarkingAll(true);
    setErrorMsg(null);
    try {
      const res = await markAllNotificationsAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(res.unreadCount);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menandai semua notifikasi.");
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleDeleteItem = async (item: BackendNotification) => {
    if (busyId === item.id) return;
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const res = await deleteNotification(item.id);
      setNotifications((prev) => prev.filter((n) => n.id !== item.id));
      setUnreadCount(res.unreadCount);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal menghapus notifikasi.");
    } finally {
      setBusyId(null);
    }
  };

  const getIconName = (type: string, read: boolean) => {
    if (read) return "notifications-outline";
    switch (type) {
      case "new_event":
        return "sparkles";
      case "ticket_issued":
      case "ticket":
        return "ticket";
      case "payment_success":
      case "payment":
        return "card";
      case "event_reminder":
      case "reminder":
        return "alarm";
      case "event_cancelled":
        return "close-circle";
      case "event_updated":
        return "information-circle";
      case "promo":
        return "pricetag";
      default:
        return "notifications";
    }
  };

  const hasMore = pagination.page < pagination.total_pages;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerTitle}>Notifications</Text>
          {unreadCount > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
            </View>
          )}
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity
            onPress={handleMarkAllRead}
            activeOpacity={0.7}
            disabled={isMarkingAll}
          >
            <Text style={styles.markAllText}>
              {isMarkingAll ? "Updating..." : "Mark all read"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Memuat notifikasi...</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            notifications.length === 0 && { flex: 1 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => loadNotifications({ page: 1, refresh: true })}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
        >
          {errorMsg && (
            <View style={styles.errorCard}>
              <View style={styles.errorTextRow}>
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={COLORS.danger}
                />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
              <TouchableOpacity
                onPress={() => loadNotifications({ page: 1 })}
                style={styles.retryBtn}
              >
                <Text style={styles.retryText}>Coba Lagi</Text>
              </TouchableOpacity>
            </View>
          )}

          {notifications.length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconWrap}>
                <Ionicons
                  name="notifications-off-outline"
                  size={40}
                  color={COLORS.primary}
                />
              </View>
              <Text style={styles.emptyTitle}>No Notifications Yet</Text>
              <Text style={styles.emptySubtitle}>
                We'll notify you when there are new events, payment
                confirmations, or ticket updates.
              </Text>
              <TouchableOpacity
                style={styles.exploreBtn}
                onPress={() => router.push("/(tabs)" as Href)}
              >
                <LinearGradient
                  colors={[COLORS.primary, COLORS.primaryDark]}
                  style={styles.exploreGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Text style={styles.exploreText}>Back to Home</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {notifications.map((alert) => {
                const isBusy = busyId === alert.id;
                return (
                  <AnimatedPressable
                    key={alert.id}
                    style={[
                      styles.alertCard,
                      !alert.is_read && styles.alertCardUnread,
                    ]}
                    onPress={() => handlePressItem(alert)}
                  >
                    <View
                      style={[
                        styles.alertIcon,
                        !alert.is_read && styles.alertIconUnread,
                      ]}
                    >
                      <Ionicons
                        name={getIconName(alert.type, alert.is_read) as any}
                        size={20}
                        color={alert.is_read ? COLORS.textMuted : COLORS.primary}
                      />
                    </View>

                    <View style={styles.alertContent}>
                      <View style={styles.alertTitleRow}>
                        <Text
                          style={[
                            styles.alertTitle,
                            !alert.is_read && styles.alertTitleUnread,
                          ]}
                          numberOfLines={1}
                        >
                          {alert.title}
                        </Text>
                        <Text style={styles.alertTime}>
                          {formatNotificationTime(alert.created_at)}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.alertMessage,
                          !alert.is_read && styles.alertMessageUnread,
                        ]}
                        numberOfLines={2}
                      >
                        {alert.message}
                      </Text>

                      <View style={styles.actionsRow}>
                        {!alert.is_read && (
                          <TouchableOpacity
                            onPress={() => handleMarkSingleRead(alert)}
                            disabled={isBusy}
                            style={styles.actionPill}
                          >
                            <Ionicons
                              name="checkmark-done-outline"
                              size={13}
                              color={COLORS.primaryDark}
                            />
                            <Text style={styles.actionPillText}>
                              Tandai dibaca
                            </Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          onPress={() => handleDeleteItem(alert)}
                          disabled={isBusy}
                          style={styles.deleteBtn}
                          accessibilityLabel="Hapus notifikasi"
                        >
                          <Ionicons
                            name="trash-outline"
                            size={14}
                            color={COLORS.textLight}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {!alert.is_read && <View style={styles.unreadDot} />}
                  </AnimatedPressable>
                );
              })}

              {hasMore && (
                <TouchableOpacity
                  onPress={() =>
                    loadNotifications({
                      page: pagination.page + 1,
                      append: true,
                    })
                  }
                  disabled={isLoadingMore}
                  style={styles.loadMoreBtn}
                >
                  {isLoadingMore ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <Text style={styles.loadMoreText}>Muat lebih banyak</Text>
                  )}
                </TouchableOpacity>
              )}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  centerBox: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, color: COLORS.textMuted },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: COLORS.bg,
  },
  headerTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: COLORS.textMain,
    letterSpacing: -0.5,
  },
  unreadBadge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: { color: COLORS.white, fontSize: 12, fontWeight: "700" },
  markAllText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.primary,
    marginBottom: 4,
  },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 20 },
  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 10,
  },
  errorTextRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  errorText: { flex: 1, fontSize: 12, color: "#9F1239" },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: "#FECDD3",
  },
  retryText: { fontSize: 11, fontWeight: "700", color: COLORS.danger },
  alertCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: COLORS.white,
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  alertCardUnread: {
    borderColor: COLORS.primary + "40",
    backgroundColor: "#FFF9FA",
  },
  alertIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  alertIconUnread: { backgroundColor: COLORS.primary + "15" },
  alertContent: { flex: 1 },
  alertTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.textMuted,
    flex: 1,
    marginRight: 8,
  },
  alertTitleUnread: { color: COLORS.textMain, fontWeight: "700" },
  alertMessage: { fontSize: 13, color: COLORS.textMuted, lineHeight: 18 },
  alertMessageUnread: { color: COLORS.textMain, opacity: 0.85 },
  alertTime: { fontSize: 11, color: COLORS.textLight, fontWeight: "500" },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  actionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.primary + "15",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  actionPillText: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.primaryDark,
  },
  deleteBtn: { padding: 4, marginLeft: "auto" },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.primary,
    marginLeft: 10,
    marginTop: 4,
  },
  loadMoreBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 4,
  },
  loadMoreText: { fontSize: 13, fontWeight: "600", color: COLORS.primaryDark },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
  },
  emptyIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.white,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    shadowColor: COLORS.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.textMain,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    paddingHorizontal: 40,
    lineHeight: 20,
    marginBottom: 20,
  },
  exploreBtn: {
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: COLORS.primaryDark,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  exploreGradient: { paddingHorizontal: 24, paddingVertical: 12 },
  exploreText: { color: COLORS.white, fontSize: 14, fontWeight: "700" },
});