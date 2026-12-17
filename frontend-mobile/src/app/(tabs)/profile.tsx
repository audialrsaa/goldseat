// src/app/(tabs)/profile.tsx
import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  Platform,
  Modal,
  Pressable,
  Animated,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useFocusEffect, type Href } from "expo-router";
import type { ComponentProps } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchMyProfile } from "../../lib/userService";
import { fetchMyTickets } from "../../lib/ticketService";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

const COLORS = {
  primary: "#F191AC",
  primaryLight: "#F8CBD7",
  primaryDark: "#C2607A",
  bg: "#F8F9FA",
  cardBg: "#FFFFFF",
  iconBg: "#FFF0F3",
  inputBg: "#FFF0F3",
  textMain: "#1F1A1C",
  textMuted: "#8C8388",
  textLight: "#A1A1AA",
  white: "#FFFFFF",
  border: "#EFEAEB",
  danger: "#E74C3C",
  dangerBg: "#FDF2F2",
  overlay: "rgba(0,0,0,0.5)",
};

interface MenuItem {
  id: string;
  icon: IoniconName;
  title: string;
  route: string;
}

interface MenuSection {
  sectionTitle: string;
  items: MenuItem[];
}

const MENU_SECTIONS: MenuSection[] = [
  {
    sectionTitle: "AKUN",
    items: [
      {
        id: "personal_info",
        icon: "person-outline",
        title: "Informasi Pribadi",
        route: "/profile/edit?tab=info",
      },
      {
        id: "change_password",
        icon: "lock-closed-outline",
        title: "Ubah Password",
        route: "/profile/edit?tab=password",
      },
    ],
  },
  {
    sectionTitle: "AKTIVITAS",
    items: [
      {
        id: "my_orders",
        icon: "receipt-outline",
        title: "Pesanan Saya",
        route: "/orders",
      },
      {
        id: "my_tickets",
        icon: "ticket-outline",
        title: "Tiket Saya",
        route: "/(tabs)/my-tickets",
      },
    ],
  },
  {
    sectionTitle: "BANTUAN",
    items: [
      {
        id: "help",
        icon: "help-circle-outline",
        title: "FAQ",
        route: "/profile/help",
      },
      {
        id: "about",
        icon: "information-circle-outline",
        title: "Tentang Aplikasi",
        route: "/profile/about",
      },
    ],
  },
];

type ProfileView = {
  name: string;
  email: string;
  avatarUrl: string | null;
};

function AnimatedPressable({ children, style, onPress }: any) {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() =>
        Animated.spring(scale, {
          toValue: 0.96,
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

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [stats, setStats] = useState<{ total: number; upcoming: number } | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [showLogoutModal, setShowLogoutModal] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadData = async () => {
        setLoading(true);

        const [remote, tickets] = await Promise.all([
          fetchMyProfile(),
          fetchMyTickets(),
        ]);
        if (!active) return;

        setStats({
          total: tickets.length,
          upcoming: tickets.filter((t: any) => t.status === "issued").length,
        });

        if (remote) {
          setProfile({
            name: remote.full_name || "",
            email: remote.email || "",
            avatarUrl: remote.photo || null,
          });
          setLoading(false);
          return;
        }

        try {
          const userDataStr = await AsyncStorage.getItem("user_data");
          if (userDataStr && active) {
            const userData = JSON.parse(userDataStr);
            setProfile({
              name: userData.full_name || "",
              email: userData.email || "",
              avatarUrl: userData.photo || null,
            });
          }
        } catch (error) {
          console.error("Gagal ambil data user:", error);
        }

        if (active) setLoading(false);
      };

      loadData();

      return () => {
        active = false;
      };
    }, [reloadKey])
  );

  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem("access_token");
      await AsyncStorage.removeItem("token");
      await AsyncStorage.removeItem("smencore_token");
      await AsyncStorage.removeItem("user_data");
      await AsyncStorage.removeItem("smencore_user");
      setShowLogoutModal(false);
      router.replace("/(auth)/login" as Href);
    } catch (error) {
      console.error("Gagal logout:", error);
    }
  };

  const renderHeader = () => {
    if (!profile) {
      if (loading) {
        return (
          <View style={styles.headerProfile}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        );
      }
      return (
        <View style={styles.headerProfile}>
          <Ionicons
            name="cloud-offline-outline"
            size={36}
            color={COLORS.textLight}
          />
          <Text style={styles.errorTitle}>Gagal memuat profile</Text>
          <Text style={styles.errorSub}>Cek koneksi atau login ulang.</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => setReloadKey((k) => k + 1)}
          >
            <Text style={styles.retryText}>Coba lagi</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <View style={styles.headerProfile}>
        <View style={styles.avatarContainer}>
          {profile.avatarUrl ? (
            <Image source={{ uri: profile.avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Ionicons name="person" size={40} color={COLORS.primaryLight} />
            </View>
          )}
          <TouchableOpacity
            style={styles.cameraBtn}
            activeOpacity={0.85}
            onPress={() => router.push("/profile/edit?tab=info" as Href)}
          >
            <Ionicons name="camera" size={14} color={COLORS.white} />
          </TouchableOpacity>
        </View>

        <Text style={styles.userName}>{profile.name}</Text>
        <Text style={styles.userEmail}>{profile.email}</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Platform.OS === "ios" ? insets.top + 10 : 20,
          paddingBottom: 40,
        }}
      >
        {renderHeader()}

        <View style={styles.statsCardContainer}>
          <AnimatedPressable
            style={styles.statsCard}
            onPress={() => router.push("/(tabs)/my-tickets" as Href)}
          >
            <View style={styles.statsCol}>
              <Text style={styles.statsLabel}>TOTAL TIKET</Text>
              <Text style={styles.statsValue}>{stats ? stats.total : "-"}</Text>
            </View>
            <View style={styles.statsDivider} />
            <View style={styles.statsCol}>
              <Text style={styles.statsLabel}>AKTIF</Text>
              <Text style={styles.statsValue}>
                {stats ? stats.upcoming : "-"}
              </Text>
            </View>
          </AnimatedPressable>
        </View>

        <View style={styles.menuSectionContainer}>
          {MENU_SECTIONS.map((section) => (
            <View key={section.sectionTitle} style={styles.sectionBlock}>
              <Text style={styles.sectionHeaderTitle}>
                {section.sectionTitle}
              </Text>
              <View style={styles.cardGroup}>
                {section.items.map((item, iIdx) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.menuItem,
                      iIdx === section.items.length - 1 && {
                        borderBottomWidth: 0,
                      },
                    ]}
                    activeOpacity={0.6}
                    onPress={() => router.push(item.route as Href)}
                  >
                    <View style={styles.menuLeft}>
                      <View style={styles.iconBox}>
                        <Ionicons
                          name={item.icon}
                          size={18}
                          color={COLORS.primaryDark}
                        />
                      </View>
                      <Text style={styles.menuTitle}>{item.title}</Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={COLORS.textLight}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}

          <AnimatedPressable
            style={styles.logoutBtn}
            onPress={() => setShowLogoutModal(true)}
          >
            <Ionicons name="log-out-outline" size={18} color={COLORS.danger} />
            <Text style={styles.logoutText}>Logout Account</Text>
          </AnimatedPressable>
        </View>
      </ScrollView>

      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <Pressable
          style={styles.modalOverlayCenter}
          onPress={() => setShowLogoutModal(false)}
        >
          <Pressable
            style={styles.alertBox}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.alertIconWrap}>
              <Ionicons name="log-out" size={28} color={COLORS.danger} />
            </View>
            <Text style={styles.alertTitle}>Logout Account?</Text>
            <Text style={styles.alertMessage}>
              Are you sure you want to log out? You will need to enter your
              password again.
            </Text>
            <View style={styles.alertButtonRow}>
              <TouchableOpacity
                style={[styles.alertBtn, styles.alertBtnCancel]}
                onPress={() => setShowLogoutModal(false)}
              >
                <Text style={styles.alertBtnTextCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.alertBtn, styles.alertBtnConfirm]}
                onPress={handleLogout}
              >
                <Text style={styles.alertBtnTextConfirm}>Yes, Logout</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  headerProfile: {
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 24,
    minHeight: 140,
    justifyContent: "center",
  },
  avatarContainer: { position: "relative", marginBottom: 12 },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 3,
    borderColor: COLORS.primaryLight,
  },
  avatarPlaceholder: {
    backgroundColor: COLORS.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  cameraBtn: {
    position: "absolute",
    bottom: 2,
    right: 2,
    backgroundColor: COLORS.primaryDark,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  userName: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 2,
  },
  userEmail: { fontSize: 13, color: COLORS.textMuted },
  errorTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.textMain,
  },
  errorSub: { marginTop: 4, fontSize: 13, color: COLORS.textMuted },
  retryBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryText: { color: COLORS.white, fontWeight: "700", fontSize: 13 },
  statsCardContainer: { paddingHorizontal: 20, marginBottom: 28 },
  statsCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 18,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 2,
    shadowColor: COLORS.textMain,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
  },
  statsCol: { flex: 1, alignItems: "center" },
  statsLabel: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.primaryDark,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  statsValue: { fontSize: 26, fontWeight: "800", color: COLORS.textMain },
  statsDivider: {
    width: 1,
    height: 40,
    backgroundColor: COLORS.border,
    marginHorizontal: 12,
  },
  menuSectionContainer: { paddingHorizontal: 20, gap: 20 },
  sectionBlock: { gap: 8 },
  sectionHeaderTitle: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.textLight,
    letterSpacing: 1,
    marginLeft: 4,
  },
  cardGroup: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
    elevation: 1,
    shadowColor: COLORS.textMain,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.iconBg,
    alignItems: "center",
    justifyContent: "center",
  },
  menuTitle: { fontSize: 14, fontWeight: "700", color: COLORS.textMain },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    paddingVertical: 15,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(231, 76, 60, 0.2)",
    marginTop: 8,
  },
  logoutText: { fontSize: 14, fontWeight: "700", color: COLORS.danger },
  modalOverlayCenter: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  alertBox: {
    backgroundColor: COLORS.white,
    borderRadius: 24,
    padding: 24,
    width: "100%",
    maxWidth: 340,
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  alertIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.dangerBg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  alertTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 8,
  },
  alertMessage: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  alertButtonRow: { flexDirection: "row", gap: 12, width: "100%" },
  alertBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  alertBtnCancel: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  alertBtnConfirm: { backgroundColor: COLORS.danger },
  alertBtnTextCancel: { fontSize: 14, fontWeight: "700", color: COLORS.textMain },
  alertBtnTextConfirm: { fontSize: 14, fontWeight: "700", color: COLORS.white },
});