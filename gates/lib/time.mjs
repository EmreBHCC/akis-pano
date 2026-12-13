// Yerel saatle zaman damgası kurucu (sabitler için). TZ=Europe/Istanbul altında koşulur.
export const t = (m, d, h = 0, mi = 0, s = 0, ms = 0) => new Date(2026, m - 1, d, h, mi, s, ms).getTime();
export const NOW = t(12, 14, 12, 0); // 14 Aralık 2026 Pazartesi 12:00 (ISO 2026-W51)
