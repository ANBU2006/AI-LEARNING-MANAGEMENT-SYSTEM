import json
import re
from typing import Any, Optional

from google import genai
from google.genai import types

from app.core.config import settings


class GeminiConfigurationError(RuntimeError):
    """Raised when Gemini API key is missing or invalid."""


class GeminiClient:
    """Wrapper around the Google Gemini API SDK."""

    def __init__(self) -> None:
        self._client: Optional[genai.Client] = None

    @property
    def is_configured(self) -> bool:
        key = (settings.GEMINI_API_KEY or "").strip()
        return bool(key) and key != "your_google_gemini_api_key_here"

    def _get_client(self) -> genai.Client:
        if not self.is_configured:
            raise GeminiConfigurationError(
                "GEMINI_API_KEY is not configured. Please add a valid Gemini API key in backend/.env."
            )
        if self._client is None:
            self._client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
        return self._client

    def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: float = 0.4,
    ) -> str:
        """Generate a text response from Gemini."""
        client = self._get_client()
        config = types.GenerateContentConfig(
            temperature=temperature,
            system_instruction=system_instruction,
        )
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=config,
        )
        text = getattr(response, "text", None)
        if not text:
            raise RuntimeError("Gemini returned an empty response.")
        return text.strip()

    def generate_json(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        temperature: float = 0.2,
    ) -> Any:
        """Generate structured JSON from Gemini and parse it safely."""
        client = self._get_client()
        config = types.GenerateContentConfig(
            temperature=temperature,
            system_instruction=system_instruction,
            response_mime_type="application/json",
        )
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=config,
        )
        raw = (getattr(response, "text", None) or "").strip()
        if not raw:
            raise RuntimeError("Gemini returned an empty JSON response.")

        # Strip optional markdown code fences if present
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.IGNORECASE | re.DOTALL).strip()
        return json.loads(cleaned)


gemini_client = GeminiClient()
