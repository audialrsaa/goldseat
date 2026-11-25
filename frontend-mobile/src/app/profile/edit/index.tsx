// src/app/profile/edit/index.tsx
import { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Pressable,
  Animated,
  Alert,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";

import {
  fetchMyProfile,
  updateMyProfile,
  uploadMyPhoto,
} from "../../../lib/userService";

const COLORS = {
  primary: "#F191AC",
  primaryLight: "#F4BBC9",
  primaryDark: "#C2607A",
  bg: "#F8F9FA",
  cardBg: "#FFFFFF",
  inputBg: "#FFF0F3",
  textMain: "#1F1A1C",
  textMuted: "#8C8388",
  textLight: "#A1A1AA",
  white: "#FFFFFF",
  shadow: "rgba(0,0,0,0.05)",
  border: "#EFEAEB",
  error: "#E74C3C",
  overlay: "rgba(0,0,0,0.5)",
};

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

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

export default function EditProfileScreen() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [initial, setInitial] = useState<{
    name: string;
    email: string;
    phone: string;
    avatarUrl: string | null;
  }>({ name: "", email: "", phone: "", avatarUrl: null });

  const [showPhotoMenu, setShowPhotoMenu] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    const remote = await fetchMyProfile();
    if (remote) {
      const initialData = {
        name: remote.full_name || "",
        email: remote.email || "",
        phone: remote.phone || "",
        avatarUrl: remote.photo || null,
      };
      setName(initialData.name);
      setEmail(initialData.email);
      setPhone(initialData.phone);
      setAvatarUrl(initialData.avatarUrl);
      setInitial(initialData);
    } else {
      setLoadFailed(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const hasChanges =
    name !== initial.name ||
    email !== initial.email ||
    phone !== initial.phone ||
    avatarUrl !== initial.avatarUrl;

  const validate = () => {
    const nextErrors: { name?: string; email?: string } = {};
    if (!name.trim()) nextErrors.name = "Nama tidak boleh kosong";
    if (!email.trim()) {
      nextErrors.email = "Email tidak boleh kosong";
    } else if (!isValidEmail(email.trim())) {
      nextErrors.email = "Format email tidak valid";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleTakePhoto = async () => {
    setShowPhotoMenu(false);
    if (Platform.OS === "web") {
      Alert.alert("Tidak didukung di web", "Gunakan 'Pilih dari Galeri' di web.");
      return;
    }
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Izin kamera ditolak", "Aktifkan izin kamera di pengaturan device.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setAvatarUrl(result.assets[0].uri);
    }
  };

  const handlePickFromLibrary = async () => {
    setShowPhotoMenu(false);
    if (Platform.OS !== "web") {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Izin galeri ditolak", "Aktifkan izin galeri di pengaturan device.");
        return;
      }
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setAvatarUrl(result.assets[0].uri);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    if (!validate()) return;

    setSaving(true);

    const profileResult = await updateMyProfile({
      full_name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
    });

    if (!profileResult.success) {
      setSaving(false);
      Alert.alert("Gagal", profileResult.message || "Gagal update profile");
      return;
    }

    if (avatarUrl && avatarUrl !== initial.avatarUrl) {
      const photoResult = await uploadMyPhoto(avatarUrl);
      if (!photoResult.success) {
        setSaving(false);
        Alert.alert("Foto gagal diupload", photoResult.message || "Coba lagi nanti");
        return;
      }
    }

    setSaving(false);
    router.back();
  };

  const handleCancel = () => {
    if (hasChanges) {
      setShowCancelModal(true);
    } else {
      router.back();
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={{ marginTop: 12, color: COLORS.textMuted }}>Memuat profile...</Text>
      </View>
    );
  }

  if (loadFailed) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center", padding: 32 }]}>
        <Ionicons name="cloud-offline-outline" size={40} color={COLORS.textLight} />
        <Text style={{ marginTop: 12, color: COLORS.textMain, fontWeight: "700", fontSize: 16 }}>
          Gagal memuat profile
        </Text>
        <Text style={{ marginTop: 6, color: COLORS.textMuted, textAlign: "center" }}>
          Cek koneksi atau login ulang, lalu coba lagi.
        </Text>
        <TouchableOpacity style={styles.retryBtn} onPress={load}>
          <Text style={styles.retryText}>Coba lagi</Text>
        </TouchableOpacity>
        <TouchableOpacity style={{ marginTop: 14 }} onPress={() => router.back()}>
          <Text style={{ color: COLORS.textMuted }}>Kembali</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={handleCancel} style={styles.headerBtn} hitSlop={10}>
          <Ionicons name="close" size={24} color={COLORS.textMain} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Profile</Text>
        <TouchableOpacity onPress={handleSave} style={styles.headerBtn} hitSlop={10} disabled={saving}>
          <Text style={[styles.saveText, saving && { opacity: 0.4 }]}>
            {saving ? "Saving..." : "Save"}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.avatarSection}>
          <View style={styles.avatarWrapper}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
            ) : (
              <View style={[styles.avatarImage, styles.avatarPlaceholder]}>
                <Ionicons name="person" size={44} color={COLORS.primaryLight} />
              </View>
            )}
            <TouchableOpacity
              style={styles.avatarEditBadge}
              onPress={() => setShowPhotoMenu(true)}
              activeOpacity={0.85}
            >
              <Ionicons name="camera" size={16} color={COLORS.white} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={() => setShowPhotoMenu(true)}>
            <Text style={styles.changePhotoText}>Change Photo</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Full Name</Text>
          <View style={[styles.inputContainer, errors.name && styles.inputContainerError]}>
            <Ionicons name="person-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={(t) => {
                setName(t);
                if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
              }}
              placeholder="Nama lengkap"
              placeholderTextColor={COLORS.textLight}
            />
          </View>
          {!!errors.name && <Text style={styles.errorText}>{errors.name}</Text>}

          <Text style={[styles.label, { marginTop: 18 }]}>Email</Text>
          <View style={[styles.inputContainer, errors.email && styles.inputContainerError]}>
            <Ionicons name="mail-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
              }}
              placeholder="email@contoh.com"
              placeholderTextColor={COLORS.textLight}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          {!!errors.email && <Text style={styles.errorText}>{errors.email}</Text>}

          <Text style={[styles.label, { marginTop: 18 }]}>Phone</Text>
          <View style={styles.inputContainer}>
            <Ionicons name="call-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="08xxxxxxxxxx"
              placeholderTextColor={COLORS.textLight}
              keyboardType="phone-pad"
            />
          </View>
        </View>

        <AnimatedPressable onPress={handleSave} style={saving ? { opacity: 0.6 } : {}}>
          <LinearGradient
            colors={[COLORS.primaryLight, COLORS.primary, COLORS.primaryDark]}
            style={styles.saveButton}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <Text style={styles.saveButtonText}>
              {saving ? "Menyimpan..." : "Save Changes"}
            </Text>
          </LinearGradient>
        </AnimatedPressable>
      </ScrollView>

      <Modal visible={showPhotoMenu} transparent animationType="fade" onRequestClose={() => setShowPhotoMenu(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowPhotoMenu(false)}>
          <Pressable style={styles.sheetContainer} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Ganti Foto Profil</Text>

            <TouchableOpacity style={styles.sheetOption} onPress={handleTakePhoto}>
              <Ionicons name="camera-outline" size={20} color={COLORS.textMain} />
              <Text style={styles.sheetOptionText}>Ambil Foto</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.sheetOption, { borderBottomWidth: 0 }]}
              onPress={handlePickFromLibrary}
            >
              <Ionicons name="images-outline" size={20} color={COLORS.textMain} />
              <Text style={styles.sheetOptionText}>Pilih dari Galeri</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.sheetCancelBtn} onPress={() => setShowPhotoMenu(false)}>
              <Text style={styles.sheetCancelText}>Batal</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={showCancelModal} transparent animationType="fade" onRequestClose={() => setShowCancelModal(false)}>
        <Pressable style={styles.modalOverlayCenter} onPress={() => setShowCancelModal(false)}>
          <Pressable style={styles.alertBox} onPress={(e) => e.stopPropagation()}>
            <View style={styles.alertIconWrap}>
              <Ionicons name="alert-circle-outline" size={32} color={COLORS.error} />
            </View>
            <Text style={styles.alertTitle}>Buang Perubahan?</Text>
            <Text style={styles.alertMessage}>
              Perubahan yang belum disimpan akan hilang jika kamu keluar dari halaman ini.
            </Text>
            <View style={styles.alertButtonRow}>
              <TouchableOpacity
                style={[styles.alertBtn, styles.alertBtnCancel]}
                onPress={() => setShowCancelModal(false)}
              >
                <Text style={styles.alertBtnTextCancel}>Tetap di sini</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.alertBtn, styles.alertBtnConfirm]}
                onPress={() => {
                  setShowCancelModal(false);
                  router.back();
                }}
              >
                <Text style={styles.alertBtnTextConfirm}>Buang</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  headerBtn: { minWidth: 44 },
  headerTitle: { fontSize: 17, fontWeight: "700", color: COLORS.textMain },
  saveText: { fontSize: 14, fontWeight: "700", color: COLORS.primary, textAlign: "right" },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 40 },
  avatarSection: { alignItems: "center", marginBottom: 28 },
  avatarWrapper: { position: "relative", marginBottom: 10 },
  avatarImage: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: COLORS.white,
  },
  avatarPlaceholder: {
    backgroundColor: COLORS.inputBg,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarEditBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: COLORS.bg,
  },
  changePhotoText: { color: COLORS.primary, fontSize: 13, fontWeight: "600" },
  form: { marginBottom: 8 },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.textMuted, marginBottom: 8 },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: COLORS.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  inputContainerError: { borderColor: COLORS.error },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.textMain,
  },
  errorText: {
    color: COLORS.error,
    fontSize: 11,
    marginTop: 6,
    marginLeft: 4,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    paddingVertical: 14,
    marginTop: 24,
  },
  saveButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "700",
  },
  retryBtn: {
    marginTop: 20,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 14,
  },
  retryText: { color: COLORS.white, fontWeight: "700", fontSize: 14 },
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
    paddingBottom: 34,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textMain,
    textAlign: "center",
    marginBottom: 12,
  },
  sheetOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sheetOptionText: {
    fontSize: 14,
    fontWeight: "500",
    color: COLORS.textMain,
  },
  sheetCancelBtn: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: COLORS.inputBg,
    alignItems: "center",
  },
  sheetCancelText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textMain,
  },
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
  },
  alertIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.bg,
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
  alertButtonRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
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
  alertBtnConfirm: {
    backgroundColor: COLORS.error,
  },
  alertBtnTextCancel: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textMain,
  },
  alertBtnTextConfirm: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.white,
  },
});