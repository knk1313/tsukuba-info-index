import re
import unicodedata

SIMILARITY_THRESHOLD = 0.6
PLACE_DISTANCE_METERS = 200
CONTAINED_MIN_LENGTH = 4
CONTAINED_SCORE = 0.8


def normalize_name(name: str) -> str:
    text = unicodedata.normalize("NFKC", name)
    return re.sub(r"[\s・、。,.]", "", text).lower()


def _trigrams(text: str) -> set[str]:
    padded = f"  {text} "
    return {padded[i : i + 3] for i in range(len(padded) - 2)}


def name_similarity(a: str, b: str) -> float:
    left, right = normalize_name(a), normalize_name(b)
    if not left or not right:
        return 0.0
    if left == right:
        return 1.0
    shorter, longer = sorted((left, right), key=len)
    if len(shorter) >= CONTAINED_MIN_LENGTH and shorter in longer:
        return CONTAINED_SCORE
    x, y = _trigrams(left), _trigrams(right)
    return len(x & y) / len(x | y)


def is_duplicate_candidate(a: str, b: str) -> bool:
    return name_similarity(a, b) >= SIMILARITY_THRESHOLD
