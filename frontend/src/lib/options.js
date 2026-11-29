// Fixed option lists used by forms. They mirror backend/app/constants.py,
// which is what the server actually validates against.

export const DISTRICTS = [
  "Faisalabad", "Lahore", "Multan", "Sahiwal", "Okara",
  "Bahawalpur", "Sargodha", "Gujranwala", "Rahim Yar Khan", "Sheikhupura",
];

export const CROPS = ["Wheat", "Rice (Basmati)", "Cotton", "Sugarcane", "Maize", "Potato"];

export const QUALITY_GRADES = ["A", "B", "C"];

export const UNITS = ["40kg (maund)", "100kg bag", "tonne"];

export const DURATIONS = [6, 12, 24, 48, 72]; // bidding window in hours

export const CROP_ICONS = {
  Wheat: "🌾",
  "Rice (Basmati)": "🍚",
  Cotton: "🏵️",
  Sugarcane: "🎋",
  Maize: "🌽",
  Potato: "🥔",
};
