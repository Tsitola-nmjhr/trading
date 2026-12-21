export const PERIODS: { value: string; label: string; days: number | null }[] = [
  { value: "7", label: "7 derniers jours", days: 7 },
  { value: "30", label: "30 derniers jours", days: 30 },
  { value: "90", label: "90 derniers jours", days: 90 },
  { value: "365", label: "12 derniers mois", days: 365 },
  { value: "tout", label: "Toute la période", days: null },
];
