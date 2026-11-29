"""Social media text normalization preserving emotional, slang, and hashtag cues."""

from __future__ import annotations

import re

try:
    import emoji
except ImportError:  # pragma: no cover
    emoji = None

_URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
_MENTION_RE = re.compile(r"@[A-Za-z0-9_]+")
_MULTISPACE_RE = re.compile(r"\s+")
_REPEAT_CHAR_RE = re.compile(r"(.)\1{3,}")


def clean_social_text(text: str, demojize: bool = True) -> str:
    """Normalize URLs and user mentions while retaining hashtags and urgency cues.

    Args:
        text: Raw social media post text.
        demojize: Convert Unicode emojis to descriptive tokens when `emoji` is installed.

    Returns:
        Cleaned text ready for Stage-1 event extraction.
    """
    if not text:
        return ""

    cleaned = _URL_RE.sub(" ", text)
    # Replace @handles with a generic token to protect privacy and reduce vocab noise.
    cleaned = _MENTION_RE.sub("@user", cleaned)
    # Strip '#' symbol from hashtags so words like #GeneralStrike remain readable tokens.
    cleaned = cleaned.replace("#", "")

    if demojize and emoji is not None:
        cleaned = emoji.demojize(cleaned, delimiters=(" :", ": "))

    # Collapse extreme character elongation (e.g., "marchhhhh" -> "marchhh")
    cleaned = _REPEAT_CHAR_RE.sub(r"\1\1\1", cleaned)
    cleaned = _MULTISPACE_RE.sub(" ", cleaned).strip()
    return cleaned
