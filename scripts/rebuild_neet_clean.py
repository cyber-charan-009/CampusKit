#!/usr/bin/env python3
"""Refresh reserved-quota NEET planning proxies without changing sourced rows.

Use --refresh-proxies on the published catalog. The positional TXT mode is the
original initializer for a pre-projection roster. Neither writes the separately
maintained score-rank model.
"""
from __future__ import annotations

import argparse
from bisect import bisect_right
import csv
import json
import re
import tempfile
import unicodedata
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATASET = ROOT / "data" / "neet-cutoffs.json"
SCORE_DATASET = ROOT / "data" / "neet-score-ranks.json"
AIR = "NEET All India Rank"
RESERVED_CATEGORIES = ("EWS", "OBC", "SC", "ST")
RESERVED_PROXY_MODELS = {"historical-category-proxy", "public-college-scenario", "bds-fee-tier-scenario"}
GOVERNMENT_AI_SEATS = {"all india", "open seat quota", "govt quota", "government quota"}
HEADER = ["College", "Course", "Internship Stipend", "Annual Fee", "Service Bond"]
BOND_START = re.compile(
    r"^(?:no\b|(?:\d+\s*[-–]\s*)?\d+\s*(?:years?|yrs?|months?|mos?|days?)\b|"
    r"optional\b|compulsory\b|service\b|rural\b|bond\b|mandatory\b|state\s+service\b)",
    re.IGNORECASE,
)
STATE_NAMES = {
    "Andhra Pradesh": ("A.P.", "AP"),
    "Arunachal Pradesh": ("Arunachal",),
    "Assam": (),
    "Bihar": (),
    "Chandigarh": (),
    "Chhattisgarh": ("C.G.", "CG"),
    "Dadra and Nagar Haveli and Daman and Diu": ("Dadra and Nagar Haveli", "Daman and Diu"),
    "Delhi": ("NCT of Delhi", "New Delhi"),
    "Goa": (),
    "Gujarat": (),
    "Haryana": (),
    "Himachal Pradesh": ("H.P.", "HP"),
    "Jammu and Kashmir": ("J&K", "Jammu & Kashmir"),
    "Jharkhand": (),
    "Karnataka": (),
    "Kerala": (),
    "Ladakh": (),
    "Lakshadweep": (),
    "Madhya Pradesh": ("M.P.", "MP"),
    "Maharashtra": (),
    "Manipur": (),
    "Meghalaya": (),
    "Mizoram": (),
    "Nagaland": (),
    "Odisha": ("Orissa",),
    "Puducherry": ("Pondicherry",),
    "Punjab": (),
    "Rajasthan": (),
    "Sikkim": (),
    "Tamil Nadu": (),
    "Telangana": (),
    "Tripura": (),
    "Uttar Pradesh": ("U.P.", "UP"),
    "Uttarakhand": ("Uttaranchal",),
    "West Bengal": (),
    "Andaman and Nicobar Islands": ("Andaman & Nicobar Islands",),
}
CITY_GROUPS = {
    "Andhra Pradesh": "Adoni|Anantapur|Anantapuramu|Eluru|Guntur|Kadapa|Kakinada|Kurnool|Machilipatnam|Mangalagiri|Nandyal|Nellore|Ongole|Paderu|Piduguralla|Rajamahendravaram|Srikakulam|Tirupati|Vijayawada|Visakhapatnam|Vizianagaram",
    "Arunachal Pradesh": "Naharlagun|Pasighat",
    "Assam": "Barpeta|Dhubri|Dibrugarh|Diphu|Guwahati|Jorhat|Kokrajhar|Lakhimpur|Nagaon|Nalbari|Silchar|Tezpur|Tinsukia",
    "Bihar": "Arrah|Begusarai|Bhagalpur|Bettiah|Darbhanga|Gaya|Hajipur|Madhepura|Madhubani|Motihari|Muzaffarpur|Nalanda|Patna|Purnea|Purnia|Sasaram",
    "Chandigarh": "Chandigarh",
    "Chhattisgarh": "Ambikapur|Balod|Balodabazar|Bhilai|Bilaspur|Dantewada|Durg|Jagdalpur|Janjgir-Champa|Jashpur|Kabeerdham|Kanker|Kawardha|Korba|Koria|Mahasamund|Manendragarh|Raigarh|Raipur|Rajnandgaon",
    "Dadra and Nagar Haveli and Daman and Diu": "Silvassa|Daman",
    "Delhi": "Delhi|New Delhi",
    "Goa": "Bambolim|Panaji",
    "Gujarat": "Ahmedabad|Bhavnagar|Dahod|Gandhinagar|Godhra|Himatnagar|Jamnagar|Junagadh|Morbi|Nadiad|Navsari|Patan|Porbandar|Rajkot|Rajpipla|Surat|Vadodara|Valsad",
    "Haryana": "Ambala|Bhiwani|Faridabad|Gurugram|Hisar|Jhajjar|Karnal|Mullana|Narnaul|Nuh|Rewari|Rohtak|Sonepat|Sonipat|Yamunanagar",
    "Himachal Pradesh": "Bilaspur|Chamba|Hamirpur|Kangra|Mandi|Nahan|Shimla|Tanda|Una",
    "Jammu and Kashmir": "Anantnag|Baramulla|Doda|Jammu|Kathua|Kupwara|Rajouri|Srinagar|Udhampur",
    "Jharkhand": "Chaibasa|Deoghar|Dhanbad|Dumka|Hazaribagh|Jamshedpur|Palamu|Ranchi",
    "Karnataka": "Bagalkot|Ballari|Belagavi|Bengaluru|Bidar|Chamarajanagar|Chikkaballapura|Chikkamagaluru|Chitradurga|Davanagere|Dharwad|Gadag|Hassan|Haveri|Hubballi|Kalaburagi|Karwar|Kodagu|Kolar|Koppal|Madikeri|Mangaluru|Mandya|Manipal|Mysuru|Raichur|Shivamogga|T. Begur|Tumakuru|Udupi|Vijayapura|Yadgir",
    "Kerala": "Alappuzha|Ernakulam|Idukki|Kannur|Kasaragod|Kochi|Kollam|Kottayam|Kozhikode|Malappuram|Manjeri|Palakkad|Pariyaram|Pathanamthitta|Thiruvananthapuram|Thrissur|Wayanad|Konni",
    "Madhya Pradesh": "Bhopal|Chhindwara|Datia|Guna|Gwalior|Indore|Jabalpur|Khandwa|Mandsaur|Morena|Neemuch|Ratlam|Rewa|Sagar|Satna|Seoni|Shahdol|Sheopur|Shivpuri|Singrauli|Ujjain|Vidisha",
    "Maharashtra": "Akola|Ambernath|Amravati|Aurangabad|Ambajogai|Bhandara|Beed|Buldhana|Chandrapur|Chhatrapati Sambhajinagar|Dharashiv|Dhule|Gadchiroli|Gondia|Hingoli|Jalgaon|Jalna|Karad|Kolhapur|Latur|Loni|Mumbai|Nagpur|Nanded|Nandurbar|Nashik|Navi Mumbai|Osmanabad|Palghar|Parbhani|Pune|Raigad|Rahata|Ratnagiri|Sangli|Satara|Solapur|Sindhudurg|Thane|Wardha|Washim|Yavatmal",
    "Manipur": "Churachandpur|Imphal",
    "Meghalaya": "Shillong",
    "Mizoram": "Aizawl",
    "Nagaland": "Kohima",
    "Odisha": "Balangir|Balasore|Baleshwar|Baripada|Bhawanipatna|Bhubaneswar|Brahmapur|Berhampur|Burla|Cuttack|Dhenkanal|Jajpur|Jharsuguda|Keonjhar|Koraput|Phulbani|Puri|Rayagada|Rourkela|Sambalpur|Sundargarh|Talcher",
    "Punjab": "Amritsar|Bathinda|Faridkot|Firozpur|Gurdaspur|Hoshiarpur|Ludhiana|Moga|Mohali|Patiala|Sangrur",
    "Rajasthan": "Ajmer|Alwar|Barmer|Banswara|Baran|Bharatpur|Bhilwara|Bikaner|Bundi|Chittorgarh|Churu|Dausa|Dholpur|Dungarpur|Hanumangarh|Jaipur|Jaisalmer|Jhalawar|Jhunjhunu|Jodhpur|Karauli|Kota|Nagaur|Pali|Sawai Madhopur|Sikar|Sirohi|Sri Ganganagar|Tonk|Udaipur",
    "Sikkim": "Gangtok",
    "Tamil Nadu": "Ariyalur|Chengalpattu|Chennai|Chidambaram|Coimbatore|Cuddalore|Dharmapuri|Dindigul|Erode|Hosur|Kallakurichi|Kanchipuram|Kanyakumari|Karur|Kattankulathur|Krishnagiri|Madurai|Nagapattinam|Namakkal|Nilgiris|Ooty|Perambalur|Pudukkottai|Ramanathapuram|Salem|Sivaganga|Thanjavur|Theni|Thoothukudi|Tiruchirappalli|Tirunelveli|Tiruppur|Tiruvallur|Thiruvallur|Tiruvannamalai|Tiruvarur|Thiruvarur|Vellore|Villupuram|Virudhunagar",
    "Telangana": "Adilabad|Asifabad|Bhadradri|Gadwal|Hyderabad|Jagtial|Jangaon|Jayashankar Bhupalpally|Jogulamba Gadwal|Kamareddy|Karimnagar|Khammam|Kodangal|Mahabubabad|Mahabubnagar|Maheshwaram|Mancherial|Medak|Mulugu|Nagarkurnool|Nalgonda|Narsampet|Narayanpet|Nirmal|Nizamabad|Quthbullapur|Ramagundam|Rajanna Sircilla|Sangareddy|Secunderabad|Siddipet|Suryapet|Vikarabad|Wanaparthy|Warangal|Yadadri",
    "Tripura": "Agartala",
    "Uttar Pradesh": "Agra|Aligarh|Amethi|Ambedkar Nagar|Ambedkarnagar|Auraiya|Ayodhya|Azamgarh|Bahraich|Banda|Barabanki|Bareilly|Badaun|Basti|Bijnor|Budaun|Bulandshahr|Chandauli|Deoria|Etah|Etawah|Faizabad|Fatehpur|Firozabad|Ghaziabad|Ghazipur|Gonda|Gorakhpur|Hardoi|Hathras|Jalaun|Jaunpur|Jhansi|Kannauj|Kanpur|Kaushambi|Kushinagar|Lakhimpur|Lalitpur|Lucknow|Maharajganj|Mainpuri|Mathura|Meerut|Mirzapur|Moradabad|Muzaffarnagar|Noida|Pilibhit|Pratapgarh|Prayagraj|Raebareli|Rae Bareli|Rampur|Saifai|Saharanpur|Sambhal|Shahjahanpur|Shamli|Shravasti|Siddharthnagar|Sitapur|Sonbhadra|Sultanpur|Unnao|Varanasi",
    "Uttarakhand": "Almora|Dehradun|Haldwani|Haridwar|Nainital|Pauri|Pithoragarh|Rishikesh|Rudrapur|Srinagar",
    "West Bengal": "Arambagh|Bankura|Barasat|Bardhaman|Burdwan|Cooch Behar|Coochbehar|Darjeeling|Diamond Harbour|Durgapur|Howrah|Jhargram|Jalpaiguri|Kalyani|Kolkata|Malda|Medinipur|Midnapore|Murshidabad|Nadia|Purulia|Raiganj|Rampurhat|Siliguri|Tamluk|Uluberia",
    "Andaman and Nicobar Islands": "Port Blair",
    "Ladakh": "Leh",
    "Lakshadweep": "Kavaratti",
    "Puducherry": "Karaikal|Puducherry",
}
CITY_ALIASES = {
    "Allahabad": "Prayagraj", "Alleppey": "Alappuzha", "Bangalore": "Bengaluru",
    "Bellary": "Ballari", "Belgaum": "Belagavi", "Calcutta": "Kolkata",
    "Calicut": "Kozhikode", "Cannanore": "Kannur", "Chinsurah": "Hooghly",
    "Cochin": "Kochi", "Gulbarga": "Kalaburagi", "Jalpaiguri": "Jalpaiguri",
    "Madras": "Chennai", "Mangalore": "Mangaluru", "Mysore": "Mysuru",
    "Osm": "Osmanabad", "Pondicherry": "Puducherry", "Poona": "Pune",
    "Simla": "Shimla", "Sonepat": "Sonipat", "Tumkur": "Tumakuru",
    "Trichur": "Thrissur", "Trichy": "Tiruchirappalli",
    "Trivandrum": "Thiruvananthapuram", "Vizag": "Visakhapatnam",
    "Rae Bareli": "Raebareli", "SAS Nagar": "Mohali",
    "Ananthapuramu": "Anantapuramu",
}
CENTRAL_MARKERS = (
    "aiims", "jipmer", "central armed police", "aiims-capfims",
    "aligarh muslim university", "amu", "banaras hindu university", "ims bhu",
    "esic", "vardhman mahavir", "safdarjung",
)
GOVERNMENT_MARKERS = (
    "government", "govt", "municipal", "autonomous state medical college",
    "gmc", "government dental", "govt dental",
)
GENERIC_SOURCE_HEADER = {
    "College", "Course", "Internship Stipend", "Annual Fee", "Service Bond",
}
RUPEE_AMOUNT = re.compile(r"₹\s*([\d,]+(?:\.\d+)?)")
NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")


def normalize(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    value = re.sub(r"\b([A-Z])\.\s*([A-Z])\.", lambda m: m.group(1) + m.group(2), value, flags=re.I)
    return " ".join(re.findall(r"[a-z0-9]+", value.lower()))


def state_aliases() -> dict[str, str]:
    result: dict[str, str] = {}
    for state, aliases in STATE_NAMES.items():
        for alias in (state, *aliases):
            result[normalize(alias)] = state
    return result


STATE_ALIASES = state_aliases()
CITY_STATE: dict[str, list[tuple[str, str]]] = defaultdict(list)
for _state, _cities in CITY_GROUPS.items():
    for _city in _cities.split("|"):
        _canonical = CITY_ALIASES.get(_city, _city)
        _candidate = (_canonical, _state)
        if _candidate not in CITY_STATE[normalize(_city)]:
            CITY_STATE[normalize(_city)].append(_candidate)
for _alias, _canonical in CITY_ALIASES.items():
    if normalize(_canonical) in CITY_STATE:
        for _candidate in CITY_STATE[normalize(_canonical)]:
            if _candidate not in CITY_STATE[normalize(_alias)]:
                CITY_STATE[normalize(_alias)].append(_candidate)


def latest_location_match(text: str, lookup: dict[str, Any]) -> tuple[str, Any] | None:
    best: tuple[int, int, str, Any] | None = None
    for phrase, value in lookup.items():
        if not phrase:
            continue
        pattern = re.compile(r"(?<![a-z0-9])" + re.escape(phrase) + r"(?![a-z0-9])")
        for match in pattern.finditer(text):
            candidate = (match.end(), len(phrase), phrase, value)
            if best is None or candidate[:2] > best[:2]:
                best = candidate
    return (best[2], best[3]) if best else None


def clean_college_name(value: str) -> str:
    parts = [re.sub(r"\s+", " ", part).strip() for part in value.split(",")]
    while len(parts) > 1 and normalize(parts[-1]) in STATE_ALIASES:
        parts.pop()
    return ", ".join(part for part in parts if part)


def extract_state_city(value: str) -> tuple[str | None, str | None]:
    text = normalize(value)
    full_state_aliases = {
        normalize(alias): state
        for state, aliases in STATE_NAMES.items()
        for alias in (state, *aliases)
        if len(normalize(alias).split()) > 1 or normalize(alias) not in {"ap", "cg", "hp", "jk", "mp", "up"}
    }
    explicit = latest_location_match(text, full_state_aliases)
    for component in reversed(value.split(",")):
        trailing_state = STATE_ALIASES.get(normalize(component))
        if trailing_state:
            explicit = (normalize(component), trailing_state)
            break
    city_match = latest_location_match(text, CITY_STATE)
    state = explicit[1] if explicit else None
    city = None
    if city_match:
        candidates = city_match[1]
        selected = next((candidate for candidate in candidates if candidate[1] == state), None) if state else None
        if selected is None:
            selected = candidates[0]
        if selected:
            city, inferred_state = selected
            state = inferred_state
    return state, city


def parse_detail(row: list[str], line_number: int) -> dict[str, str]:
    if len(row) < 5:
        raise ValueError(f"line {line_number}: expected at least five fields")
    fragments = row[2:]
    stipend_end = next(
        (i for i, value in enumerate(fragments) if "/month" in value.lower()),
        None,
    )
    if stipend_end is None:
        raise ValueError(f"line {line_number}: stipend field must end in /month")
    bond_start = next(
        (i for i, value in enumerate(fragments) if BOND_START.match(value.strip())),
        None,
    )
    if bond_start is None or bond_start <= stipend_end:
        raise ValueError(f"line {line_number}: could not identify the service-bond field")
    stipend = ",".join(fragments[: stipend_end + 1]).strip()
    fee = ",".join(fragments[stipend_end + 1 : bond_start]).strip()
    bond = ",".join(fragments[bond_start:]).strip()
    if not stipend or not fee or not bond:
        raise ValueError(f"line {line_number}: a medical detail is empty")
    return {"internshipStipend": stipend, "annualFeeDisplay": fee, "serviceBond": bond}


def stipend_number(value: str) -> float | None:
    amounts = [float(x.replace(",", "")) for x in RUPEE_AMOUNT.findall(value)]
    if amounts:
        return max(amounts)
    amounts = [float(x.replace(",", "")) for x in NUMBER.findall(value)]
    return max(amounts) if amounts else None


def fee_number(value: str) -> float | None:
    amounts = [float(x.replace(",", "")) for x in RUPEE_AMOUNT.findall(value)]
    return amounts[0] if amounts else None


def bond_applies(value: str) -> bool:
    return not bool(re.match(r"^\s*no\s+(?:rural\s+)?bond\b", value, re.IGNORECASE))


def compact_cutoff(record: dict[str, Any]) -> dict[str, Any]:
    return {
        "year": record.get("year"),
        "quota": record.get("counsellingQuota") or record.get("quota"),
        "category": record.get("category") or record.get("candidateCategory"),
        "openingRank": record.get("openingRank"),
        "closingRank": record.get("closingRank"),
        "round": record.get("round"),
        "rankBasis": record.get("rankBasis"),
        "seatQuota": record.get("seatQuota"),
        "source": record.get("source"),
    }


def seat_quota_priority(record: dict[str, Any]) -> int:
    seat_quota = normalize(str(record.get("seatQuota") or ""))
    if any(marker in seat_quota for marker in ("all india", "open seat quota", "govt quota", "government quota")):
        return 0
    if any(marker in seat_quota for marker in ("deemed paid", "self financed merit")):
        return 1
    if "management quota" in seat_quota:
        return 3
    if any(marker in seat_quota for marker in ("employees state insurance", " esi ", "nri", "foreign")):
        return 4
    return 2


def cutoff_round_order(record: dict[str, Any]) -> int:
    round_name = normalize(str(record.get("round") or ""))
    if "stray" in round_name:
        return 100
    if "mop up" in round_name:
        return 90
    match = re.search(r"\bround\s+(\d+)\b", round_name)
    return int(match.group(1)) if match else 0


def choose_cutoff(records: list[dict[str, Any]]) -> dict[str, Any]:
    return min(
        records,
        key=lambda item: (
            seat_quota_priority(item),
            -cutoff_round_order(item),
            -int(item.get("closingRank") or 0),
            normalize(str(item.get("seatQuota") or "")),
            str(item.get("source") or ""),
        ),
    )


def deduplicate_cutoffs(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    grouped: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for record in records:
        grouped[(str(record.get("quota") or ""), str(record.get("category") or ""))].append(record)

    result: list[dict[str, Any]] = []
    for candidates in grouped.values():
        latest_year = max(int(item.get("year") or 0) for item in candidates)
        latest_candidates = [item for item in candidates if int(item.get("year") or 0) == latest_year]
        latest = dict(choose_cutoff(latest_candidates))
        previous_years = [int(item.get("year") or 0) for item in candidates if int(item.get("year") or 0) < latest_year]
        if previous_years:
            previous_year = max(previous_years)
            previous_candidates = [
                item for item in candidates if int(item.get("year") or 0) == previous_year
            ]
            matching_quota = [
                item for item in previous_candidates
                if normalize(str(item.get("seatQuota") or ""))
                == normalize(str(latest.get("seatQuota") or ""))
            ]
            matching_tier = [
                item for item in previous_candidates
                if seat_quota_priority(item) == seat_quota_priority(latest)
            ]
            previous = choose_cutoff(matching_quota or matching_tier) if matching_quota or matching_tier else None
            if previous:
                latest["previousYear"] = previous.get("year")
                latest["previousYearClosingRank"] = previous.get("closingRank")
                latest["previousYearRound"] = previous.get("round")
                latest["previousYearSeatQuota"] = previous.get("seatQuota")
        result.append(latest)
    return sorted(
        result,
        key=lambda item: (
            int(item.get("year") or 0),
            str(item.get("quota") or ""),
            str(item.get("category") or ""),
        ),
    )


def old_cutoffs(
    old: dict[str, Any], source_names: set[str]
) -> tuple[dict[str, list[dict[str, Any]]], dict[str, Counter[str]]]:
    cutoff_map: dict[str, list[dict[str, Any]]] = defaultdict(list)
    type_votes: dict[str, Counter[str]] = defaultdict(Counter)
    clean_records = old.get("records", [])

    if clean_records and isinstance(clean_records[0].get("cutoffs"), list):
        for record in clean_records:
            source_name = record.get("sourceName") or record.get("college")
            if source_name not in source_names:
                continue
            cutoff_map[source_name].extend(record.get("cutoffs") or [])
            if record.get("collegeType"):
                type_votes[source_name][record["collegeType"]] += 1
        return cutoff_map, type_votes

    detail_rows = old.get("medicalCollegeDetails") or {}
    alias_owner: dict[tuple[str, str], str] = {}
    for key, details in detail_rows.items():
        source_name = details.get("sourceCollegeName") or key
        if source_name not in source_names:
            continue
        course = str(details.get("course") or "").upper()
        for alias in details.get("aliases") or []:
            alias_owner[(course, alias)] = source_name

    for record in clean_records:
        course = str(record.get("course") or "").upper()
        source_name = alias_owner.get((course, record.get("college")))
        if source_name is None:
            continue
        cutoff_map[source_name].append(compact_cutoff(record))
        if record.get("type"):
            type_votes[source_name][record["type"]] += 1
    return cutoff_map, type_votes


def classify_college(
    name: str, course: str, type_votes: Counter[str]
) -> str:
    normalized_name = normalize(name)
    if any(normalize(marker) in normalized_name for marker in CENTRAL_MARKERS):
        return "AIIMS / Central Govt"
    private_votes = type_votes.get("Deemed/Private", 0) + type_votes.get("Deemed / Private", 0)
    government_votes = type_votes.get("Govt MBBS", 0) + type_votes.get("Govt BDS", 0)
    if private_votes > government_votes:
        return "Deemed / Private"
    if government_votes or any(normalize(marker) in normalized_name for marker in GOVERNMENT_MARKERS):
        return "Govt MBBS" if course == "MBBS" else "Govt BDS"
    return "Deemed / Private"


def valid_score_model() -> dict[str, Any]:
    model = json.loads(SCORE_DATASET.read_bytes())
    for difficulty in ("moderate", "easy", "tough"):
        score_curve = model["scenarios"][difficulty]
        knots = score_curve["knots"]
        if (not 28 <= len(knots) <= 35 or knots[0][0] != 0 or knots[-1][0] != 720
                or any(not 1 <= low <= high <= score_curve["referenceAppeared"] for _, low, high in knots)
                or any(x >= y or lo < next_lo or hi < next_hi
                       for (x, lo, hi), (y, next_lo, next_hi) in zip(knots, knots[1:]))):
            raise ValueError(f"Invalid {difficulty} NEET score model in {SCORE_DATASET}")
    return model


def proxy_base(row: dict[str, Any], open_row: dict[str, Any] | None) -> int | None:
    """Return a comparable UR AIR only for an eligible unsourced reserved row."""
    if (row.get("model") not in RESERVED_PROXY_MODELS or row.get("category") not in RESERVED_CATEGORIES
            or not row.get("available", True) or row.get("rankBasis") != AIR
            or row.get("projectionMethod") == "unchanged-historical-baseline"
            or not row.get("categoryBasis", "").startswith("Category planning proxy")):
        return None
    aiq = row.get("quota") == "AIQ" and row.get("quotaLabel") == "AIQ / central counselling"
    state = row.get("quota") == "SQ" and row.get("annualFeeBasis") == "State / government-quota fee"
    if not (aiq or state):
        return None
    reference = row.get("historicalReference") or {}
    if row["model"] == "historical-category-proxy":
        if reference.get("category") != "UR" or reference.get("rankBasis", row["rankBasis"]) != AIR:
            return None
        if aiq and normalize(reference.get("seatQuota") or "") not in GOVERNMENT_AI_SEATS:
            return None
        base = reference.get("closingRank")
    else:
        if not open_row or not open_row.get("available", True) or open_row.get("rankBasis") != AIR:
            return None
        open_reference = open_row.get("historicalReference") or {}
        if aiq and open_reference and normalize(open_reference.get("seatQuota") or "") not in GOVERNMENT_AI_SEATS:
            return None
        base = open_row.get("closingRank")
    return base if isinstance(base, int) and base > 0 else None


def reserved_air_knots(category_model: dict[str, Any], course: str, category: str) -> list[tuple[int, float]]:
    knots = [(0, 0.0)]
    for tier in category_model["tiers"][course]:
        ur = tier["ur"]
        projected = ur * tier["multipliers"][category]
        if ur <= knots[-1][0] or projected < knots[-1][1] or projected < ur:
            raise ValueError(f"Invalid NEET reserved AIR knots: {course} / {category}")
        knots.append((ur, projected))
    return knots


def reserved_air(ur: int, knots: list[tuple[int, float]], ceiling: int) -> int:
    # Interpolate AIR rather than the multiplier; a decreasing ratio must not
    # make the reserved closing AIR improve as the corresponding UR AIR rises.
    i = bisect_right(knots, (ur, float("inf"))) - 1
    left_ur, left_air = knots[i]
    if i == len(knots) - 1:
        projected = left_air + ur - left_ur
    else:
        right_ur, right_air = knots[i + 1]
        projected = left_air + (ur - left_ur) * (right_air - left_air) / (right_ur - left_ur)
    return max(1, min(ceiling, round(projected)))


def refresh_neet_proxies(dataset: dict[str, Any], category_model: dict[str, Any] | None = None) -> int:
    meta = dataset["meta"]
    methodology = meta["projectionMethodology"]
    model = category_model if category_model is not None else methodology.get("categories")
    if not isinstance(model, dict):
        raise ValueError("No audited category tier model; supply --category-model on first refresh")
    curves = {(course, category): reserved_air_knots(model, course, category)
              for course in ("MBBS", "BDS") for category in RESERVED_CATEGORIES}
    changed = 0
    for record in dataset["records"]:
        open_rows = {r["quota"]: r for r in record["cutoffs"] if r["category"] == "UR"}
        for row in record["cutoffs"]:
            base = proxy_base(row, open_rows.get(row["quota"]))
            if base is None:
                continue
            category = row["category"]
            closing = reserved_air(base, curves[record["course"], category], model["maxAIR"][category])
            label = "Category planning proxy · MCC AIR tiers; verify seat availability and reservation"
            if row["quota"] == "SQ":
                label = "Category planning proxy · MCC pattern applied to SQ; verify the state subcategory and seat"
            if (row["closingRank"], row["categoryBasis"]) != (closing, label):
                changed += 1
                row.update(closingRank=closing, categoryBasis=label)
    methodology["categories"] = model
    methodology["historical-category-proxy"] = (
        "For a missing reserved category, use the comparable historical UR AIR with the applicable "
        "rank tier. The source year and AIR remain exact in historicalReference; the estimated reserved "
        "AIR is separate. Open competition receives no caste adjustment."
    )
    if "bds-fee-tier-scenario" in methodology:
        methodology["bds-fee-tier-scenario"] = methodology["bds-fee-tier-scenario"].replace(
            "Reserved-route category multipliers reuse the documented illustrative factors; no caste advantage is assumed for open management.",
            "Supported government-quota SQ rows use the audited MCC BDS tier pattern; open management receives no caste adjustment.",
        )
    meta["scoreToRankNotice"] = (
        "The predictor uses data/neet-score-ranks.json (2027 Tough, Moderate and Easy; 0–720). "
        "The legacy 2025 scoreToRank table is retained for compatibility, not used in the predictor."
    )
    return changed


def write_dataset(path: Path, dataset: dict[str, Any]) -> None:
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent,
                                         prefix=path.name + ".", suffix=".tmp", delete=False) as handle:
            temporary = Path(handle.name)
            json.dump(dataset, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", type=Path, help="the five-column initial college text file")
    parser.add_argument("--dataset", type=Path, default=DATASET, help="NEET dataset to rebuild")
    parser.add_argument("--refresh-proxies", action="store_true", help="preserve the published roster and refresh only reserved AIR proxies")
    parser.add_argument("--category-model", type=Path, help="optional model generated by audit_neet_category_ratios.py")
    args = parser.parse_args()

    if args.refresh_proxies == bool(args.source):
        parser.error("choose either --refresh-proxies or a roster TXT source")
    old: dict[str, Any] = json.loads(args.dataset.read_bytes())
    if args.refresh_proxies:
        valid_score_model()
        category_model = json.loads(args.category_model.read_bytes()) if args.category_model else None
        changed = refresh_neet_proxies(old, category_model)
        write_dataset(args.dataset, old)
        print(f"Refreshed {changed:,} reserved NEET proxy rows. Historical rows and roster details were not rebuilt.")
        return
    if args.category_model:
        parser.error("--category-model is only used by --refresh-proxies")
    if old.get("meta", {}).get("activeCutoffYear"):
        parser.error("the TXT initializer would discard projected catalog records; use --refresh-proxies for this dataset")

    with args.source.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.reader(handle))
    if not rows or rows[0] != HEADER:
        raise ValueError(f"expected source header: {','.join(HEADER)}")

    score_to_rank = old.get("scoreToRank", old.get("scoreAir"))
    if not isinstance(score_to_rank, list) or len(score_to_rank) != 581:
        raise ValueError("the existing 720-to-140 score-to-rank table is missing or incomplete")

    parsed_by_pair: dict[tuple[str, str], tuple[str, dict[str, str], int]] = {}
    for line_number, row in enumerate(rows[1:], start=2):
        name = re.sub(r"\s+", " ", row[0]).strip()
        course = row[1].strip().upper()
        if course not in {"MBBS", "BDS"}:
            raise ValueError(f"line {line_number}: unsupported course {course!r}")
        details = parse_detail(row, line_number)
        key = (name, course)
        if key in parsed_by_pair:
            previous = parsed_by_pair[key][1]
            if previous != details:
                raise ValueError(f"line {line_number}: duplicate college/course has conflicting values")
            continue
        parsed_by_pair[key] = (name, details, line_number)

    if len(parsed_by_pair) != 616:
        raise ValueError(f"expected exactly 616 unique college/course records, found {len(parsed_by_pair)}")

    source_names = {name for name, _ in parsed_by_pair}
    cutoff_map, type_votes = old_cutoffs(old, source_names)
    missing_location: list[str] = []
    records: list[dict[str, Any]] = []
    seen_clean_pairs: set[tuple[str, str]] = set()
    cutoff_count = 0
    for (source_name, course), (name, details, _) in parsed_by_pair.items():
        college = clean_college_name(name)
        pair = (college, course)
        if pair in seen_clean_pairs:
            raise ValueError(f"college cleanup created a duplicate record: {pair}")
        seen_clean_pairs.add(pair)
        state, city = extract_state_city(name)
        if not state or not city:
            missing_location.append(name)
        cutoffs = cutoff_map.get(source_name, [])
        deduplicated: dict[str, dict[str, Any]] = {}
        for cutoff in cutoffs:
            compact = compact_cutoff(cutoff) if "closingRank" not in cutoff else cutoff
            signature = json.dumps(compact, sort_keys=True, ensure_ascii=False)
            deduplicated[signature] = compact
        cutoff_rows = deduplicate_cutoffs(list(deduplicated.values()))
        cutoff_count += len(cutoff_rows)
        records.append({
            "college": college,
            "sourceName": source_name,
            "state": state,
            "city": city,
            "course": course,
            "collegeType": classify_college(name, course, type_votes[source_name]),
            **details,
            "stipendNumeric": stipend_number(details["internshipStipend"]),
            "annualFeeNumeric": fee_number(details["annualFeeDisplay"]),
            "hasBond": bond_applies(details["serviceBond"]),
            "nirfMedianPackage": None,
            "cutoffs": cutoff_rows,
        })

    if missing_location:
        preview = "\n".join(f"- {name}" for name in missing_location[:30])
        raise ValueError(
            f"could not infer state and city for {len(missing_location)} rows:\n{preview}"
        )

    records.sort(key=lambda item: (item["college"].casefold(), item["course"]))
    dataset = {
        "meta": {
            "dataset": "NEET UG clean college/course roster",
            "updated": date.today().isoformat(),
            "rosterSource": "User-provided Neet Colleges list.txt",
            "rosterStatus": "User-provided text; stipend, fee, and bond values are unverified and have no source URLs",
            "cutoffStatus": (
                "Only existing sourced cutoff rows matched to this roster are retained. One latest "
                "year row is kept per college, course, quota, and category; a comparable prior-year "
                "closing rank is stored for trend display. No cutoff ranks are estimated."
            ),
            "scoreToRankNotice": (
                "Preserved the existing 720-to-140 score/AIR mapping. NTA does not publish an "
                "exact rank for every score; the mapping retains its published-band uncertainty."
            ),
            "nirfNotice": (
                "NIRF median-package values were not supplied or present in the existing medical "
                "records; values remain null rather than being inferred."
            ),
            "collegeCount": len(records),
            "courseCounts": dict(sorted(Counter(item["course"] for item in records).items())),
            "recordsWithCutoffs": sum(bool(item["cutoffs"]) for item in records),
            "cutoffRowCount": cutoff_count,
            "stateQuotaCoverage": "Retained only for colleges with existing sourced state-merit rows; no AIR-to-state-rank conversion.",
        },
        "scoreToRank": score_to_rank,
        "records": records,
    }

    temporary = args.dataset.with_suffix(args.dataset.suffix + ".tmp")
    temporary.write_text(json.dumps(dataset, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(args.dataset)
    print(
        f"Rebuilt {len(records)} college/course records; "
        f"{dataset['meta']['recordsWithCutoffs']} have sourced cutoffs "
        f"({cutoff_count} cutoff rows). "
        f"Location inference complete for all records."
    )


if __name__ == "__main__":
    main()
