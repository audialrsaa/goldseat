export const formatRupiah = (amount: number) =>
  `Rp ${Math.round(amount).toLocaleString("id-ID")}`;

export function formatEventDate(
  date?: string | null,
  startTime?: string | null
) {
  if (!date) return "Tanggal belum ditentukan";

  const text = new Date(`${date}T00:00:00`).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return startTime ? `${text} • ${startTime.slice(0, 5)} WIB` : text;
}