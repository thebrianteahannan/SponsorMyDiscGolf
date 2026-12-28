export function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const INTEREST_LABELS: Record<string, string> = {
  discbags: "Disc bags",
  towels: "Towels",
  sandbags: "Sand bags",
  retrievers: "Disc retrievers",
  shoes: "Shoes",
  shirts: "Shirts",
  shorts: "Shorts",
  skirts: "Skirts",
  pants: "Pants",
  socks: "Socks",
  minis: "Minis",
  discs: "Discs",
  gas: "Gas",
  carmaintenance: "Car Maintenance",
  hotel: "Hotel / Airbnb",
  registrationfees: "Registration Fees",
  food: "Food",
};

export function interestLabel(value: string) {
  return INTEREST_LABELS[value] ?? value.charAt(0).toUpperCase() + value.slice(1);
}

export function formatFollowers(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
