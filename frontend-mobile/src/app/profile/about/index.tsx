// src/app/profile/about/index.tsx
import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";

const APP_NAME = "SMEncore";
const APP_VERSION = Constants.expoConfig?.version;

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  bg: "#F9F3F3",
  cardBg: "#FFFFFF",
  inputBg: "#FAF0F2",
  textMain: "#4A232E",
  textMuted: "#8C5866",
  textLight: "#B38B95",
  white: "#FFFFFF",
  border: "rgba(194, 96, 122, 0.12)",
};

const FEATURES = [
  {
    icon: "ticket-outline" as const,
    title: "Buy Concert Tickets",
    description: "Browse concerts and book your tickets right from the app.",
  },
  {
    icon: "albums-outline" as const,
    title: "All Your Tickets in One Place",
    description: "See your upcoming, active and used tickets in My Tickets.",
  },
];

export default function AboutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleGoBackToProfile = () => {
    router.replace("/(tabs)/profile");
  };

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.header,
          { paddingTop: Platform.OS === "ios" ? insets.top + 10 : 42 },
        ]}
      >
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={handleGoBackToProfile}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={20} color={COLORS.textMain} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>About</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.appCard}>
          <LinearGradient
            colors={[COLORS.primary, COLORS.primaryDark]}
            style={styles.logoBadge}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Ionicons name="musical-notes" size={32} color={COLORS.white} />
          </LinearGradient>
          <Text style={styles.appName}>{APP_NAME}</Text>
          {!!APP_VERSION && <Text style={styles.appVersion}>Version {APP_VERSION}</Text>}
          <Text style={styles.appDescription}>
            Buy concert tickets and keep them all in one place.
          </Text>
        </View>

        <Text style={styles.sectionHeaderTitle}>KEY FEATURES</Text>
        <View style={styles.cardGroup}>
          {FEATURES.map((feat, index) => (
            <View
              key={feat.title}
              style={[
                styles.featureItem,
                index === FEATURES.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <View style={styles.featureIconBox}>
                <Ionicons name={feat.icon} size={18} color={COLORS.primaryDark} />
              </View>
              <View style={styles.featureInfo}>
                <Text style={styles.featureTitle}>{feat.title}</Text>
                <Text style={styles.featureDesc}>{feat.description}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    backgroundColor: COLORS.bg,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.cardBg,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
    shadowColor: COLORS.textMain,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.textMain,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
  },
  appCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    marginBottom: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 1,
    shadowColor: COLORS.textMain,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
  },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    elevation: 4,
    shadowColor: COLORS.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  appName: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.textMain,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  appVersion: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: "600",
    marginBottom: 12,
  },
  appDescription: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 18,
    fontWeight: "500",
  },
  sectionHeaderTitle: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.textLight,
    letterSpacing: 1,
    marginBottom: 10,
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
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  featureIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  featureInfo: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textMain,
    marginBottom: 2,
  },
  featureDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 16,
    fontWeight: "500",
  },
});