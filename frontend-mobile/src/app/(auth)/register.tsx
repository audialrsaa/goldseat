// src/app/(auth)/register.tsx
import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Link, useRouter, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

import { ENDPOINTS } from "../../lib/api";

const BG = "#F7EEED";
const CARD_BG = "#FFFFFF";
const INPUT_BG = "#FAE6E7";
const ACCENT = "#F191AC";
const ACCENT_SOFT = "#F4BBC9";
const ACCENT_DARK = "#C2607A";
const TEXT_MAIN = "#3A252D";
const TEXT_MUTED = "#9C7C87";

function isValidEmail(v: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export default function RegisterScreen() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [errorMsg, setErrorMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleRegister = async () => {
    if (!fullName.trim() || !email.trim() || !phone.trim() || !password) {
      setErrorMsg("Semua field wajib diisi");
      return;
    }
    if (!isValidEmail(email.trim())) {
      setErrorMsg("Format email tidak valid");
      return;
    }
    if (password.length < 8) {
      setErrorMsg("Password minimal 8 karakter");
      return;
    }

    setErrorMsg("");
    setIsLoading(true);

    try {
      const response = await fetch(ENDPOINTS.register, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Registrasi gagal");
      }

      router.replace({
        pathname: "/(auth)/login",
        params: { registered: "1" },
      } as Href);
    } catch (error: any) {
      setErrorMsg(error.message || "Terjadi kesalahan pada jaringan");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Hero: gambar besar + gradient shading tetap ada, tanpa logo kecil/smEncore */}
        <View style={styles.hero}>
          <Image
            source={require("../../../assets/images/sment.jpg")}
            style={styles.heroImage}
          />
          <LinearGradient
            colors={[
              "rgba(58,37,45,0.10)",
              "rgba(58,37,45,0.45)",
              "rgba(58,37,45,0.78)",
            ]}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>

        {/* Card dengan soft blush gradient + shadow */}
        <LinearGradient
          colors={["#FFF3F6", "#FFFFFF", "#FFFFFF"]}
          locations={[0, 0.28, 1]}
          style={styles.card}
        >
          <Text style={styles.cardTitle}>Create Account</Text>
          <Text style={styles.cardSubtitle}>
            Sign up to book concert tickets and manage your orders.
          </Text>

          <Text style={styles.label}>Full Name</Text>
          <View style={styles.inputWrap}>
            <Ionicons name="person-outline" size={18} color={TEXT_MUTED} />
            <TextInput
              style={styles.input}
              placeholder="Your full name"
              placeholderTextColor={TEXT_MUTED}
              value={fullName}
              onChangeText={setFullName}
              editable={!isLoading}
            />
          </View>

          <Text style={[styles.label, { marginTop: 14 }]}>Email Address</Text>
          <View style={styles.inputWrap}>
            <Ionicons name="mail-outline" size={18} color={TEXT_MUTED} />
            <TextInput
              style={styles.input}
              placeholder="you@email.com"
              placeholderTextColor={TEXT_MUTED}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
              editable={!isLoading}
            />
          </View>

          <Text style={[styles.label, { marginTop: 14 }]}>Phone Number</Text>
          <View style={styles.inputWrap}>
            <Ionicons name="call-outline" size={18} color={TEXT_MUTED} />
            <TextInput
              style={styles.input}
              placeholder="08xxxxxxxxxx"
              placeholderTextColor={TEXT_MUTED}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
              editable={!isLoading}
            />
          </View>

          <Text style={[styles.label, { marginTop: 14 }]}>Password</Text>
          <View style={styles.inputWrap}>
            <Ionicons name="lock-closed-outline" size={18} color={TEXT_MUTED} />
            <TextInput
              style={styles.input}
              placeholder="Minimal 8 karakter"
              placeholderTextColor={TEXT_MUTED}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
              editable={!isLoading}
            />
            <TouchableOpacity onPress={() => setShowPassword((v) => !v)}>
              <Ionicons
                name={showPassword ? "eye-off-outline" : "eye-outline"}
                size={18}
                color={TEXT_MUTED}
              />
            </TouchableOpacity>
          </View>

          {errorMsg ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color="#D9534F" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            onPress={handleRegister}
            activeOpacity={0.85}
            disabled={isLoading}
            style={styles.submitWrap}
          >
            <LinearGradient
              colors={
                isLoading
                  ? ["#D9C8CE", "#B9A5AD"]
                  : [ACCENT_SOFT, ACCENT, ACCENT_DARK]
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.submitButton}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Text style={styles.submitText}>Create Account</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>

          <Text style={styles.terms}>
            By creating an account, you agree to our Terms of Service and
            Privacy Policy.
          </Text>

          <Text style={styles.footerText}>
            Have an account?{" "}
            <Link href={"/(auth)/login" as Href} style={styles.footerLink}>
              Log in here
            </Link>
          </Text>
        </LinearGradient>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scrollContent: { flexGrow: 1, paddingBottom: 60 },

  hero: { height: 280, justifyContent: "flex-end", position: "relative" },
  heroImage: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },

  card: {
    flex: 1,
    backgroundColor: CARD_BG,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -28,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 28,
    shadowColor: "#3A252D",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 10,
  },
  cardTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: TEXT_MAIN,
    letterSpacing: -0.5,
  },
  cardSubtitle: {
    marginTop: 6,
    marginBottom: 22,
    fontSize: 13,
    color: TEXT_MUTED,
    lineHeight: 18,
  },

  label: {
    fontSize: 12,
    fontWeight: "700",
    color: TEXT_MUTED,
    marginBottom: 6,
    marginLeft: 2,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: INPUT_BG,
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "rgba(194,96,122,0.18)",
    shadowColor: ACCENT_DARK,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 14,
    color: TEXT_MAIN,
  },

  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 14,
  },
  errorText: { color: "#D9534F", fontSize: 12, flex: 1, fontWeight: "500" },

  submitWrap: {
    marginTop: 22,
    borderRadius: 24,
    shadowColor: ACCENT_DARK,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.32,
    shadowRadius: 12,
    elevation: 6,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 24,
    paddingVertical: 16,
  },
  submitText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15, letterSpacing: 0.2 },

  terms: {
    color: TEXT_MUTED,
    fontSize: 11,
    textAlign: "center",
    marginTop: 20,
    marginBottom: 18,
    lineHeight: 16,
  },
  footerText: { textAlign: "center", color: TEXT_MAIN, fontSize: 13 },
  footerLink: { color: ACCENT_DARK, fontWeight: "700" },
});