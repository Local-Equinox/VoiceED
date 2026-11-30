"""Category-specific report questions and their server-side validation.

The frontend mirrors these questions in frontend/lib/reportCategories.js; keep the
keys and option values in sync. Labels live in the frontend; the server only needs
keys, option values, requirements and lengths.
"""

import json

from fastapi import HTTPException

INVOLVEMENT = ("experienced", "witnessed", "told")

# key -> (required, allowed option values or None for free text, max length for text)
QUESTIONS = {
    "facilities": {
        "issue_type": (
            True,
            ("damaged", "utilities", "sanitation", "accessibility", "hazard", "other"),
            None,
        ),
        "specific_area": (False, None, 120),
    },
    "academic": {
        "concern_type": (
            True,
            ("grading", "instruction", "schedule", "records", "other"),
            None,
        ),
        "course_or_department": (False, None, 120),
    },
    "student_services": {
        "office": (True, None, 120),
        "concern_type": (True, ("delay", "service", "policy", "fees", "other"), None),
    },
    "bullying_harassment": {
        "involvement": (True, INVOLVEMENT, None),
        "nature": (
            True,
            (
                "bullying",
                "harassment",
                "sexual_harassment",
                "discrimination",
                "online",
                "other",
            ),
            None,
        ),
        "ongoing": (True, ("yes", "no", "unsure"), None),
    },
    "safety_security": {
        "involvement": (True, INVOLVEMENT, None),
        "concern_type": (
            True,
            ("theft", "violence", "suspicious", "substances", "security_lapse", "other"),
            None,
        ),
        "immediate_danger": (True, ("yes", "no"), None),
    },
    "wellbeing": {
        "about": (True, ("self", "someone_else"), None),
        "concern_type": (
            True,
            ("stress", "emotional", "self_harm", "support_access", "other"),
            None,
        ),
    },
    "other": {},
}

# Categories whose shared "Location" field is mandatory.
LOCATION_REQUIRED = {"facilities"}


def parse_category_details(category: str, raw, location=None):
    """Validate answers for the selected category and return a clean dict (or None)."""
    questions = QUESTIONS.get(category)
    if questions is None:
        raise HTTPException(422, "Select a valid report category")
    if category in LOCATION_REQUIRED and not (location or "").strip():
        raise HTTPException(422, "Enter the building or facility for this report")
    if raw in (None, ""):
        answers = {}
    elif isinstance(raw, dict):
        answers = raw
    else:
        try:
            answers = json.loads(raw)
        except (TypeError, ValueError):
            raise HTTPException(422, "Category details must be valid JSON")
    if not isinstance(answers, dict):
        raise HTTPException(422, "Category details must be an object")
    unknown = set(answers) - set(questions)
    if unknown:
        raise HTTPException(
            422, f"Unexpected details for this category: {', '.join(sorted(unknown))}"
        )
    clean = {}
    for key, (required, options, max_length) in questions.items():
        value = answers.get(key)
        value = value.strip() if isinstance(value, str) else value
        if value in (None, ""):
            if required:
                raise HTTPException(422, f"Answer every required question ({key})")
            continue
        if not isinstance(value, str):
            raise HTTPException(422, f"Invalid answer for {key}")
        if options is not None and value not in options:
            raise HTTPException(422, f"Invalid answer for {key}")
        if max_length is not None and len(value) > max_length:
            raise HTTPException(
                422, f"Keep {key.replace('_', ' ')} to {max_length} characters"
            )
        clean[key] = value
    return clean or None
