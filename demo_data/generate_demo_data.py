import csv
import hashlib
import json
import os
import random

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
random.seed(42)


def hash_password(password: str) -> str:
    salt = "recoveriq-salt-2026"
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 10000)
    return dk.hex()


AGENTS = [
    {
        "name": "Rohan Kulkarni",
        "city": "Mumbai",
        "pin_codes": "400001,400002,400050,400051",
        "lat": 19.0607,
        "lng": 72.8362,
        "route": [[19.0607, 72.8362], [19.0544, 72.8402], [19.0480, 72.8450], [19.0607, 72.8362]],
    },
    {
        "name": "Sneha Patil",
        "city": "Mumbai",
        "pin_codes": "400053,400058,400070,400076",
        "lat": 19.1197,
        "lng": 72.8464,
        "route": [[19.1197, 72.8464], [19.1136, 72.8697], [19.1075, 72.8800], [19.1197, 72.8464]],
    },
    {
        "name": "Amitabh Joshi",
        "city": "Mumbai",
        "pin_codes": "400012,400014,400022,400028",
        "lat": 19.0178,
        "lng": 72.8478,
        "route": [[19.0178, 72.8478], [19.0250, 72.8550], [19.0110, 72.8410], [19.0178, 72.8478]],
    },
    {
        "name": "Vikram Joshi",
        "city": "Pune",
        "pin_codes": "411001,411004,411005,411014",
        "lat": 18.5204,
        "lng": 73.8567,
        "route": [[18.5204, 73.8567], [18.5314, 73.8446], [18.5362, 73.8939], [18.5204, 73.8567]],
    },
    {
        "name": "Ananya Nair",
        "city": "Pune",
        "pin_codes": "411028,411038,411045,411057",
        "lat": 18.5074,
        "lng": 73.8077,
        "route": [[18.5074, 73.8077], [18.5590, 73.7868], [18.5679, 73.9143], [18.5074, 73.8077]],
    },
    {
        "name": "Pratik Deshmukh",
        "city": "Pune",
        "pin_codes": "411007,411009,411021,411033",
        "lat": 18.5529,
        "lng": 73.8797,
        "route": [[18.5529, 73.8797], [18.5600, 73.8900], [18.5450, 73.8700], [18.5529, 73.8797]],
    },
]

MUMBAI_AREAS = [
    ("400001", 18.9388, 72.8353), ("400050", 19.0596, 72.8295), ("400053", 19.1363, 72.8277),
    ("400070", 19.0728, 72.8826), ("400076", 19.1176, 72.9060), ("400014", 19.0178, 72.8478),
]
PUNE_AREAS = [
    ("411001", 18.5204, 73.8567), ("411004", 18.5196, 73.8400), ("411014", 18.5679, 73.9143),
    ("411028", 18.5089, 73.9259), ("411038", 18.5074, 73.8077), ("411045", 18.5590, 73.7868),
]

FIRST_NAMES = [
    "Aarav", "Priya", "Rahul", "Meera", "Siddharth", "Kavita", "Arjun", "Neha", "Karan", "Pooja",
    "Omkar", "Swati", "Nikhil", "Aditi", "Rohan", "Tanvi", "Saurabh", "Manasi", "Vivek", "Gauri",
    "Rajesh", "Snehal", "Varun", "Anjali", "Deepak", "Shruti", "Pranav", "Nandini", "Harsh", "Komal",
]
LAST_NAMES = [
    "Sharma", "Deshmukh", "Verma", "Iyer", "Mehta", "Rao", "Kapoor", "Gupta", "Malhotra", "Hegde",
    "Bhosale", "Kulkarni", "Pawar", "Gokhale", "Deshpande", "Chitale", "Jadhav", "Kale", "Shinde", "Patwardhan",
]

borrowers = [
    {
        "account_number": "LN-1001", "name": "Aarav Sharma", "phone": "+91-9820110001",
        "city": "Mumbai", "state": "Maharashtra", "pin_code": "400001",
        "lat": 18.9388, "lng": 72.8353,
        "overdue_amount": 45000, "emi_amount": 15000, "days_past_due": 65,
        "missed_emis": 3, "broken_promises": 0, "failed_auto_debits": 2, "sentiment": "negative",
    },
    {
        "account_number": "LN-1002", "name": "Priya Deshmukh", "phone": "+91-9820110002",
        "city": "Mumbai", "state": "Maharashtra", "pin_code": "400050",
        "lat": 19.0596, "lng": 72.8295,
        "overdue_amount": 45000, "emi_amount": 15000, "days_past_due": 65,
        "missed_emis": 3, "broken_promises": 2, "failed_auto_debits": 3, "sentiment": "negative",
    },
]

for i in range(3, 61):
    is_mumbai = i <= 30
    city = "Mumbai" if is_mumbai else "Pune"
    pin, base_lat, base_lng = random.choice(MUMBAI_AREAS if is_mumbai else PUNE_AREAS)
    lat = round(base_lat + random.uniform(-0.012, 0.012), 4)
    lng = round(base_lng + random.uniform(-0.012, 0.012), 4)
    emi = random.choice([6000, 8500, 11000, 13000, 15000, 18500, 22000])
    missed = random.randint(1, 5)
    dpd = missed * random.randint(14, 24)
    borrowers.append({
        "account_number": f"LN-{1000 + i}",
        "name": f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}",
        "phone": f"+91-98{20000000 + i * 137}",
        "city": city,
        "state": "Maharashtra",
        "pin_code": pin,
        "lat": lat,
        "lng": lng,
        "overdue_amount": emi * missed,
        "emi_amount": emi,
        "days_past_due": dpd,
        "missed_emis": missed,
        "broken_promises": random.randint(0, 3),
        "failed_auto_debits": random.randint(0, 4),
        "sentiment": random.choice(["positive", "neutral", "negative"]),
    })

users = [
    {"username": "aarav.sharma", "password_hash": hash_password("demo123"), "role": "Borrower", "display_name": "Aarav Sharma", "borrower_account": "LN-1001"},
    {"username": "rohan.agent", "password_hash": hash_password("demo123"), "role": "Field Agent", "display_name": "Rohan Kulkarni", "agent_name": "Rohan Kulkarni"},
    {"username": "vikram.agent", "password_hash": hash_password("demo123"), "role": "Field Agent", "display_name": "Vikram Joshi", "agent_name": "Vikram Joshi"},
    {"username": "l1.manager", "password_hash": hash_password("demo123"), "role": "L1 Manager", "display_name": "Meenakshi Rao (L1)"},
    {"username": "l2.manager", "password_hash": hash_password("demo123"), "role": "L2 Manager", "display_name": "Suresh Menon (L2)"},
    {"username": "executive", "password_hash": hash_password("demo123"), "role": "Executive", "display_name": "Rajiv Kapoor (Exec)"},
]

with open(os.path.join(OUT_DIR, "agents.json"), "w", encoding="utf-8") as f:
    json.dump(AGENTS, f, indent=2)

with open(os.path.join(OUT_DIR, "borrowers.json"), "w", encoding="utf-8") as f:
    json.dump(borrowers, f, indent=2)

with open(os.path.join(OUT_DIR, "users.json"), "w", encoding="utf-8") as f:
    json.dump(users, f, indent=2)

with open(os.path.join(OUT_DIR, "sample_upload.csv"), "w", newline="", encoding="utf-8") as f:
    writer = csv.writer(f)
    writer.writerow(["account_number", "name", "phone", "city", "state", "pin_code", "overdue_amount", "emi_amount", "days_past_due", "missed_emis"])
    writer.writerow(["LN-1001", "Aarav Sharma", "+91-9820110001", "Mumbai", "Maharashtra", "400001", "45000", "15000", "65", "3"])
    writer.writerow(["LN-2001", "Kiran Deshmukh", "+91-9822990001", "Pune", "Maharashtra", "411001", "24000", "12000", "35", "2"])

print(f"Generated {len(AGENTS)} agents, {len(borrowers)} borrowers, {len(users)} users.")
