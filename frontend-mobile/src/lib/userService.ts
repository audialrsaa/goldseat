// src/lib/userService.ts
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "./api";

const PROFILE_ME = `${API_URL}/api/profile/me`;
const PROFILE_PHOTO = `${API_URL}/api/profile/me/photo`;
const PROFILE_PASSWORD = `${API_URL}/api/profile/me/password`;

const getToken = async () => await AsyncStorage.getItem("access_token");

export type MyProfile = {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  photo?: string | null;
};

export const fetchMyProfile = async (): Promise<MyProfile | null> => {
  try {
    const token = await getToken();
    if (!token) return null;

    const response = await fetch(PROFILE_ME, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await response.json();
    if (json.status === "success") {
      await AsyncStorage.setItem("user_data", JSON.stringify(json.data));
      return json.data as MyProfile;
    }
    return null;
  } catch (error) {
    console.error("Error fetch my profile:", error);
    return null;
  }
};

export const updateMyProfile = async (payload: {
  full_name?: string;
  email?: string;
  phone?: string;
}): Promise<{ success: boolean; data?: MyProfile; message?: string }> => {
  try {
    const token = await getToken();
    if (!token) return { success: false, message: "Tidak ada token" };

    const response = await fetch(PROFILE_ME, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const json = await response.json();

    if (json.status === "success") {
      await AsyncStorage.setItem("user_data", JSON.stringify(json.data));
      return { success: true, data: json.data };
    }
    return { success: false, message: json.message || "Gagal update profile" };
  } catch (error) {
    console.error("Error update my profile:", error);
    return { success: false, message: "Kesalahan jaringan" };
  }
};

export const uploadMyPhoto = async (
  uri: string
): Promise<{ success: boolean; data?: MyProfile; message?: string }> => {
  try {
    const token = await getToken();
    if (!token) return { success: false, message: "Tidak ada token" };

    const formData = new FormData();

    if (Platform.OS === "web") {
      // Web: uri berupa blob:/data: -> ambil jadi Blob lalu kirim sebagai file asli
      const blob = await (await fetch(uri)).blob();
      const mimeType = blob.type || "image/jpeg";
      const ext = mimeType === "image/png" ? "png" : "jpg";
      formData.append("photo", blob, `avatar_${Date.now()}.${ext}`);
    } else {
      // Native (Expo Go / APK): format khusus React Native
      const fileName = uri.split("/").pop() || `avatar_${Date.now()}.jpg`;
      const fileType = fileName.split(".").pop()?.toLowerCase() || "jpg";
      const mimeType = fileType === "png" ? "image/png" : "image/jpeg";

      // @ts-ignore
      formData.append("photo", {
        uri,
        name: fileName,
        type: mimeType,
      });
    }

    // Jangan set Content-Type manual, biar boundary multipart otomatis
    const response = await fetch(PROFILE_PHOTO, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const json = await response.json();

    if (json.status === "success") {
      await AsyncStorage.setItem("user_data", JSON.stringify(json.data));
      return { success: true, data: json.data };
    }
    return { success: false, message: json.message || "Gagal upload foto" };
  } catch (error) {
    console.error("Error upload photo:", error);
    return { success: false, message: "Kesalahan jaringan" };
  }
};

export const changeMyPassword = async (payload: {
  old_password: string;
  new_password: string;
}): Promise<{ success: boolean; message?: string }> => {
  try {
    const token = await getToken();
    if (!token) return { success: false, message: "Tidak ada token, silakan login ulang" };

    const response = await fetch(PROFILE_PASSWORD, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const json = await response.json();

    if (json.status === "success") {
      return { success: true, message: json.message };
    }
    return { success: false, message: json.message || "Gagal mengubah kata sandi" };
  } catch (error) {
    console.error("Error change password:", error);
    return { success: false, message: "Kesalahan jaringan" };
  }
};