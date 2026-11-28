import { Alert } from "react-native";

export type NoticeTone = "info" | "success" | "error";

export type Notice = {
  title: string;
  message?: string;
  tone: NoticeTone;
};

type Listener = (notice: Notice) => void;

let listener: Listener | null = null;

export function subscribeNotice(fn: Listener) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

/**
 * Tampilkan notifikasi modal. Nada (warna/ikon) ditebak dari judul:
 * mengandung "gagal" -> error, "berhasil" -> success, selain itu info.
 */
export function notify(title: string, message?: string, tone?: NoticeTone) {
  const resolved: NoticeTone =
    tone ??
    (/gagal/i.test(title) ? "error" : /berhasil/i.test(title) ? "success" : "info");

  if (listener) {
    listener({ title, message, tone: resolved });
  } else {
    // NoticeHost belum terpasang
    Alert.alert(title, message);
  }
}