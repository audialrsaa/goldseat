// src/app/profile/about/index.tsx
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

export default function AboutScreen() {
  const router = useRouter();
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => router.replace("/(tabs)/profile")}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={20} color="#1F1A1C" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tentang Aplikasi</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.logoWrap}>
            <Ionicons name="information" size={28} color="#C2607A" />
          </View>
          <Text style={styles.title}>
            sm<Text style={{ color: "#F191AC" }}>Encore</Text>
          </Text>
          <Text style={styles.subtitle}>FAN PORTAL</Text>
          <Text style={styles.desc}>
            smEncore adalah platform pemesanan tiket konser resmi SM
            Entertainment. Pesan tiket, kelola pesanan, dan dapatkan e-ticket
            dengan QR code langsung di akunmu.
          </Text>
          <Text style={styles.version}>Versi 1.0.0 · © 2026 smEncore</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F8F9FA" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 42,
    paddingBottom: 14,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EFEAEB",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 17, fontWeight: "700", color: "#1F1A1C" },
  content: { padding: 20 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#EFEAEB",
    padding: 24,
    alignItems: "center",
  },
  logoWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#FDF0F4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: "800", color: "#1F1A1C" },
  subtitle: {
    fontSize: 10,
    letterSpacing: 2,
    color: "#A1A1AA",
    marginTop: 2,
    textTransform: "uppercase",
  },
  desc: {
    marginTop: 16,
    fontSize: 13,
    lineHeight: 20,
    color: "#6B6468",
    textAlign: "center",
  },
  version: { marginTop: 16, fontSize: 11, color: "#8C8388" },
});