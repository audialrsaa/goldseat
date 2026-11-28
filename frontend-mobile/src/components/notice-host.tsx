// src/components/notice-host.tsx
import React, { useEffect, useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../constants/booking-colors";
import { subscribeNotice, type Notice } from "../lib/notify";

const TONES = {
  info: { icon: "time-outline", color: COLORS.primaryDark, bg: COLORS.inputBg },
  success: { icon: "checkmark-circle-outline", color: "#3E9B6B", bg: "#E6F4EC" },
  error: { icon: "alert-circle-outline", color: COLORS.error, bg: "#FBE9E8" },
};

export default function NoticeHost() {
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => subscribeNotice(setNotice), []);

  const close = () => setNotice(null);
  const tone = TONES[notice?.tone ?? "info"];

  return (
    <Modal
      visible={notice !== null}
      transparent
      animationType="fade"
      onRequestClose={close}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={[styles.iconCircle, { backgroundColor: tone.bg }]}>
            <Ionicons name={tone.icon as any} size={32} color={tone.color} />
          </View>

          <Text style={styles.title}>{notice?.title}</Text>
          {!!notice?.message && <Text style={styles.message}>{notice.message}</Text>}

          <TouchableOpacity style={styles.btn} activeOpacity={0.85} onPress={close}>
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.btnGradient}
            >
              <Text style={styles.btnText}>Oke</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(74, 35, 46, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: COLORS.cardBg,
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    alignItems: "center",
    elevation: 12,
    shadowColor: COLORS.textMain,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.textMain,
    textAlign: "center",
    marginBottom: 6,
  },
  message: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  btn: { alignSelf: "stretch", borderRadius: 14, overflow: "hidden", marginTop: 6 },
  btnGradient: { alignItems: "center", justifyContent: "center", paddingVertical: 13 },
  btnText: { color: COLORS.white, fontSize: 14, fontWeight: "700" },
});