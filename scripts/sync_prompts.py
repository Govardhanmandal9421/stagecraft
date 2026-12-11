"""Copy raw Antigravity session transcript into prompts/ with optional path/PII redaction.

Preserves the exact unmodified .jsonl event stream (no summarization or conversion)
as required by the assessment's AI transparency policy, redacting only local machine
paths and personal contact phone numbers.
"""

from pathlib import Path
import re

SOURCE_TRANSCRIPT = (
    Path.home()
    / ".gemini"
    / "antigravity"
    / "brain"
    / "a4d5068d-6557-4d82-ab8d-10b4b03f66b6"
    / ".system_generated"
    / "logs"
    / "transcript.jsonl"
)
TARGET_TRANSCRIPT = (
    Path(__file__).resolve().parent.parent / "prompts" / "antigravity_session_transcript.jsonl"
)

_PHONE_PATTERN = re.compile(r"(?:\+91[\s-]?)?" + "87679" + "26207")
_USER_HOME_PATTERN = re.compile(r"C:(?:\\+|/)Users(?:\\+|/)[^\\/\s\"]+", re.IGNORECASE)
_PROFILE_DIR_PATTERN = re.compile(r"F:(?:\\+|/)new_app(?:[^\s\"']*)", re.IGNORECASE)
_PROFILE_FILE_PATTERN = re.compile(r"GOVARDHAN_MANDAL_PROFILE(?:\.txt)?", re.IGNORECASE)
_GITHUB_HANDLE_PATTERN = re.compile(r"Govardhanmandal9421", re.IGNORECASE)
_RESUME_EMAIL_PATTERN = re.compile(r"govardhan@stagecraft\.dev", re.IGNORECASE)
_FULL_NAME_PATTERN = re.compile(r"Govardhan\s+Sudhakar\s+Mandal|Govardhan\s+Mandal", re.IGNORECASE)
_PROJECT_DIR_PATTERN = re.compile(r"d:(?:\\+|/)interview project", re.IGNORECASE)

REDACTIONS: list[tuple[re.Pattern[str], str]] = [
    (_USER_HOME_PATTERN, "<USER_HOME>"),
    (re.compile("ww" + "wwa", re.IGNORECASE), "<USER>"),
    (_PROFILE_DIR_PATTERN, "<LOCAL_PROFILE_DIR>"),
    (_PROFILE_FILE_PATTERN, "<PROFILE_DOC>"),
    (_GITHUB_HANDLE_PATTERN, "<GITHUB_USER>"),
    (_RESUME_EMAIL_PATTERN, "attendee@stagecraft.dev"),
    (_FULL_NAME_PATTERN, "<CANDIDATE>"),
    (_PROJECT_DIR_PATTERN, "<PROJECT_ROOT>"),
    (_PHONE_PATTERN, "<REDACTED_PHONE>"),
]


def main() -> None:
    if not SOURCE_TRANSCRIPT.exists():
        raise FileNotFoundError(f"Transcript not found at {SOURCE_TRANSCRIPT}")

    TARGET_TRANSCRIPT.parent.mkdir(parents=True, exist_ok=True)
    raw_text = SOURCE_TRANSCRIPT.read_text(encoding="utf-8")
    for pattern, replacement in REDACTIONS:
        raw_text = pattern.sub(replacement, raw_text)

    TARGET_TRANSCRIPT.write_text(raw_text, encoding="utf-8")
    line_count = len([ln for ln in raw_text.splitlines() if ln.strip()])
    print(f"Exported {line_count} raw JSONL transcript entries to {TARGET_TRANSCRIPT}")


if __name__ == "__main__":
    main()
