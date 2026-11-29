"""Allowed values shared by validation. Keep in sync with frontend/src/lib/mockData.js enums."""

DISTRICTS = [
    "Faisalabad", "Lahore", "Multan", "Sahiwal", "Okara",
    "Bahawalpur", "Sargodha", "Gujranwala", "Rahim Yar Khan", "Sheikhupura",
]

ROLES = ("farmer", "buyer", "officer")
PUBLIC_ROLES = ("farmer", "buyer")  # roles anyone may register for
STATUSES = ("PENDING_VERIFICATION", "VERIFIED", "REJECTED")

CROPS = ["Wheat", "Rice (Basmati)", "Cotton", "Sugarcane", "Maize", "Potato"]
GRADES = ["A", "B", "C"]
UNITS = ["40kg (maund)", "100kg bag", "tonne"]

# Bidding window a farmer may choose, in hours (deadline is set by the server clock)
DURATIONS_HOURS = [6, 12, 24, 48, 72]

# Reference prices are always PKR per 40 kg (one maund)
PRICE_UNIT = "PKR / 40kg"

MAX_BID = 10_000_000
