// src/app/profile/help/index.tsx
import { useState } from "react";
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

const COLORS = {
  primary: "#F191AC",
  primaryDark: "#C2607A",
  bg: "#F9F3F3",
  cardBg: "#FFFFFF",
  textMain: "#4A232E",
  textMuted: "#8C5866",
  textLight: "#B38B95",
  white: "#FFFFFF",
  border: "rgba(194, 96, 122, 0.12)",
};

const FAQS = [
  {
    id: "1",
    question: "How do I see my tickets?",
    answer:
      "Open My Tickets from the bottom menu. Your tickets are grouped into Upcoming, Active and Used. Tap a ticket to see its details.",
  },
  {
    id: "2",
    question: "How do I update my profile?",
    answer:
      "Go to Profile > Personal Information to change your name, email, phone number and profile photo.",
  },
  {
    id: "3",
    question: "How do I change my password?",
    answer:
      "Go to Profile > Change Password. Enter your current password, then a new one with at least 8 characters.",
  },
  {
    id: "4",
    question: "How do I log out?",
    answer: "Go to Profile and tap Logout Account.",
  },
];

export default function HelpCenterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleFaq = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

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
        <Text style={styles.headerTitle}>Help & Support</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <LinearGradient
          colors={[COLORS.primary, COLORS.primaryDark]}
          style={styles.heroBanner}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <Text style={styles.heroTitle}>How can we help you?</Text>
          <Text style={styles.heroSubtitle}>
            Quick answers about your tickets and your account.
          </Text>
        </LinearGradient>

        <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>

        <View style={styles.faqList}>
          {FAQS.map((faq, index) => {
            const expanded = expandedId === faq.id;
            const isLast = index === FAQS.length - 1;
            return (
              <View
                key={faq.id}
                style={[styles.faqItem, isLast && { borderBottomWidth: 0 }]}
              >
                <TouchableOpacity
                  style={styles.faqQuestionRow}
                  activeOpacity={0.7}
                  onPress={() => toggleFaq(faq.id)}
                >
                  <Text style={styles.faqQuestion}>{faq.question}</Text>
                  <Ionicons
                    name={expanded ? "chevron-up" : "chevron-down"}
                    size={18}
                    color={COLORS.textLight}
                  />
                </TouchableOpacity>
                {expanded && <Text style={styles.faqAnswer}>{faq.answer}</Text>}
              </View>
            );
          })}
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
  heroBanner: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    elevation: 2,
    shadowColor: COLORS.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.white,
    marginBottom: 6,
  },
  heroSubtitle: {
    fontSize: 12,
    color: "rgba(255,255,255,0.9)",
    lineHeight: 18,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.textMain,
    marginBottom: 10,
    marginLeft: 4,
  },
  faqList: {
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
  faqItem: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  faqQuestionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  faqQuestion: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textMain,
    fontWeight: "700",
    paddingRight: 8,
  },
  faqAnswer: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 18,
    marginTop: 8,
    fontWeight: "500",
  },
});