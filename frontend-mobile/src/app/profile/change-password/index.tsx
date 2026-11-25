// src/app/profile/change-password/index.tsx
import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Pressable,
  Animated,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { changeMyPassword } from "../../../lib/userService";

const COLORS = {
  primary: "#F191AC",
  primaryLight: "#F8CBD7",
  primaryDark: "#C2607A",
  bg: "#F9F3F3",
  cardBg: "#FFFFFF",
  inputBg: "#FAF0F2",
  textMain: "#4A232E",
  textMuted: "#8C5866",
  textLight: "#B38B95",
  white: "#FFFFFF",
  border: "rgba(194, 96, 122, 0.12)",
  error: "#E74C3C",
  success: "#2E7D32",
  successBg: "#E8F5E9",
  overlay: "rgba(74, 35, 46, 0.4)",
};

function AnimatedPressable({ children, style, onPress }: any) {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => Animated.spring(scale, { toValue: 0.96, useNativeDriver: true, speed: 50, bounciness: 6 }).start()}
      onPressOut={() => Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 8 }).start()}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

export default function ChangePasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [errors, setErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  const [saving, setSaving] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const handleGoBackToProfile = () => {
    router.replace("/(tabs)/profile");
  };

  const validate = () => {
    const nextErrors: typeof errors = {};

    if (!currentPassword) {
      nextErrors.currentPassword = "Kata sandi saat ini wajib diisi";
    }

    if (!newPassword) {
      nextErrors.newPassword = "Kata sandi baru wajib diisi";
    } else if (newPassword.length < 8) {
      nextErrors.newPassword = "Kata sandi minimal 8 karakter";
    } else if (newPassword === currentPassword) {
      nextErrors.newPassword = "Kata sandi baru harus berbeda dari yang lama";
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = "Konfirmasi kata sandi wajib diisi";
    } else if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = "Konfirmasi kata sandi tidak cocok";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async () => {
    if (saving) return;
    if (!validate()) return;

    setSaving(true);
    const result = await changeMyPassword({
      old_password: currentPassword,
      new_password: newPassword,
    });
    setSaving(false);

    if (result.success) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowSuccess(true);
      return;
    }

    const message = result.message || "Gagal mengubah kata sandi";
    if (message.toLowerCase().includes("lama")) {
      setErrors((p) => ({ ...p, currentPassword: message }));
    } else {
      Alert.alert("Gagal", message);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Header */}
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
        <Text style={styles.headerTitle}>Change Password</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.sectionHeaderTitle}>UPDATE YOUR PASSWORD</Text>

        <View style={styles.formCard}>
          {/* Current Password */}
          <Text style={styles.label}>Current Password</Text>
          <View style={[styles.inputContainer, errors.currentPassword && styles.inputError]}>
            <Ionicons name="key-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.input}
              value={currentPassword}
              onChangeText={(text) => {
                setCurrentPassword(text);
                if (errors.currentPassword)
                  setErrors((p) => ({ ...p, currentPassword: undefined }));
              }}
              placeholder="Masukkan kata sandi lama"
              placeholderTextColor={COLORS.textLight}
              secureTextEntry={!showCurrent}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowCurrent(!showCurrent)}>
              <Ionicons
                name={showCurrent ? "eye-off-outline" : "eye-outline"}
                size={18}
                color={COLORS.textMuted}
              />
            </TouchableOpacity>
          </View>
          {!!errors.currentPassword && (
            <Text style={styles.errorText}>{errors.currentPassword}</Text>
          )}

          {/* New Password */}
          <Text style={[styles.label, { marginTop: 16 }]}>New Password</Text>
          <View style={[styles.inputContainer, errors.newPassword && styles.inputError]}>
            <Ionicons name="lock-closed-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.input}
              value={newPassword}
              onChangeText={(text) => {
                setNewPassword(text);
                if (errors.newPassword)
                  setErrors((p) => ({ ...p, newPassword: undefined }));
              }}
              placeholder="Minimal 8 karakter"
              placeholderTextColor={COLORS.textLight}
              secureTextEntry={!showNew}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowNew(!showNew)}>
              <Ionicons
                name={showNew ? "eye-off-outline" : "eye-outline"}
                size={18}
                color={COLORS.textMuted}
              />
            </TouchableOpacity>
          </View>
          {!!errors.newPassword && (
            <Text style={styles.errorText}>{errors.newPassword}</Text>
          )}

          {/* Confirm Password */}
          <Text style={[styles.label, { marginTop: 16 }]}>Confirm New Password</Text>
          <View style={[styles.inputContainer, errors.confirmPassword && styles.inputError]}>
            <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (errors.confirmPassword)
                  setErrors((p) => ({ ...p, confirmPassword: undefined }));
              }}
              placeholder="Ulangi kata sandi baru"
              placeholderTextColor={COLORS.textLight}
              secureTextEntry={!showConfirm}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowConfirm(!showConfirm)}>
              <Ionicons
                name={showConfirm ? "eye-off-outline" : "eye-outline"}
                size={18}
                color={COLORS.textMuted}
              />
            </TouchableOpacity>
          </View>
          {!!errors.confirmPassword && (
            <Text style={styles.errorText}>{errors.confirmPassword}</Text>
          )}
        </View>

        {/* Save Button */}
        <AnimatedPressable
          onPress={handleSave}
          style={[styles.saveBtnWrapper, saving && { opacity: 0.6 }]}
        >
          <LinearGradient
            colors={[COLORS.primaryLight, COLORS.primary, COLORS.primaryDark]}
            style={styles.saveButton}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <Text style={styles.saveButtonText}>
              {saving ? "Updating Password..." : "Update Password"}
            </Text>
          </LinearGradient>
        </AnimatedPressable>
      </ScrollView>

      {/* Modal Success */}
      <Modal
        visible={showSuccess}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSuccess(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowSuccess(false)}>
          <Pressable style={styles.alertBox} onPress={(e) => e.stopPropagation()}>
            <View style={styles.alertIconWrap}>
              <Ionicons name="checkmark" size={32} color={COLORS.success} />
            </View>
            <Text style={styles.alertTitle}>Berhasil!</Text>
            <Text style={styles.alertMessage}>
              Kata sandi kamu sudah diperbarui. Gunakan kata sandi baru ini saat login berikutnya.
            </Text>
            <TouchableOpacity
              style={styles.alertBtn}
              onPress={() => {
                setShowSuccess(false);
                handleGoBackToProfile();
              }}
            >
              <Text style={styles.alertBtnText}>OK</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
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
  sectionHeaderTitle: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.textLight,
    letterSpacing: 1,
    marginBottom: 10,
    marginLeft: 4,
  },
  formCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 1,
    shadowColor: COLORS.textMain,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    marginBottom: 24,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textMuted,
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.inputBg,
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  inputError: {
    borderColor: COLORS.error,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 13,
    color: COLORS.textMain,
    fontWeight: "600",
  },
  errorText: {
    fontSize: 11,
    color: COLORS.error,
    marginTop: 4,
    marginLeft: 4,
    fontWeight: "500",
  },
  saveBtnWrapper: {
    marginTop: 8,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    paddingVertical: 14,
  },
  saveButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "700",
  },
  modalOverlay: {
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
  },
  alertIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.successBg,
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
  alertBtn: {
    backgroundColor: COLORS.success,
    paddingVertical: 14,
    borderRadius: 14,
    width: "100%",
    alignItems: "center",
  },
  alertBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.white,
  },
});