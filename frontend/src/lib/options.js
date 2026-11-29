// Phase 1 mock data. Replaced by the FastAPI + SQLite backend in Phase 2.

export const DISTRICTS = [
  "Faisalabad", "Lahore", "Multan", "Sahiwal", "Okara",
  "Bahawalpur", "Sargodha", "Gujranwala", "Rahim Yar Khan", "Sheikhupura",
];

export const CROPS = ["Wheat", "Rice (Basmati)", "Cotton", "Sugarcane", "Maize", "Potato"];

export const QUALITY_GRADES = ["A", "B", "C"];

export const UNITS = ["40kg (maund)", "100kg bag", "tonne"];

// Reference prices published by market officers (PKR per 40kg maund)
export const REFERENCE_PRICES = [
  { crop: "Wheat", price: 3900, change: 2.1 },
  { crop: "Rice (Basmati)", price: 9800, change: -1.4 },
  { crop: "Cotton", price: 8450, change: 0.8 },
  { crop: "Sugarcane", price: 475, change: 0.0 },
  { crop: "Maize", price: 2650, change: 3.5 },
  { crop: "Potato", price: 2200, change: -4.2 },
];

// Landing page: live market activity cards (PKR per 40kg)
export const MARKET_ACTIVITY = [
  { crop: "Wheat", price: 3900, unit: "40kg", change: 2.1, icon: "🌾" },
  { crop: "Rice", price: 9800, unit: "40kg", change: -1.4, icon: "🍚" },
  { crop: "Cotton", price: 8450, unit: "40kg", change: 0.8, icon: "🏵️" },
  { crop: "Maize", price: 2650, unit: "40kg", change: 3.5, icon: "🌽" },
  { crop: "Sugarcane", price: 475, unit: "40kg", change: 0.3, icon: "🎋" },
];

// Landing page: 6 months of reference prices per crop
export const MONTHLY_PRICE_HISTORY = {
  Wheat: [3450, 3520, 3610, 3700, 3820, 3900],
  Rice: [10400, 10250, 10100, 9950, 9900, 9800],
  Cotton: [7900, 8050, 8200, 8300, 8380, 8450],
};
export const MONTH_LABELS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];

// Listings owned by the demo farmer. `endsInMs` is relative so deadlines
// are always in the future when the page loads; absolute times are computed
// on the client only (see FarmerDashboard).
export const SEED_LISTINGS = [
  { id: "L-1001", crop: "Wheat", quantity: 120, unit: "40kg (maund)", grade: "A", minPrice: 3850, district: "Faisalabad", bids: 7, endsInMs: 1000 * 60 * 60 * 26, sold: false },
  { id: "L-1002", crop: "Maize", quantity: 80, unit: "40kg (maund)", grade: "B", minPrice: 2550, district: "Okara", bids: 3, endsInMs: 1000 * 60 * 47, sold: false },
  { id: "L-1003", crop: "Potato", quantity: 40, unit: "100kg bag", grade: "A", minPrice: 5200, district: "Sahiwal", bids: 11, endsInMs: 1000 * 60 * 60 * 5, sold: false },
  { id: "L-1004", crop: "Cotton", quantity: 25, unit: "40kg (maund)", grade: "B", minPrice: 8300, district: "Multan", bids: 5, endsInMs: -1000 * 60 * 60 * 30, sold: true },
  { id: "L-1005", crop: "Rice (Basmati)", quantity: 60, unit: "40kg (maund)", grade: "A", minPrice: 9600, district: "Sheikhupura", bids: 0, endsInMs: -1000 * 60 * 60 * 3, sold: false },
];
