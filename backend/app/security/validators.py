"""Skema input (pydantic). Semua endpoint menolak input yang tidak lolos skema."""

from __future__ import annotations

import re
from datetime import datetime
from urllib.parse import urlparse

from flask import jsonify, request
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

LAT_RANGE = (-11.5, 6.5)
LNG_RANGE = (94.5, 141.5)  # batas my-location MAGMA
EVENT_ID = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")


def _clean_text(value: str | None) -> str | None:
    """Nama/judul masuk ke header email dan tampilan: tolak karakter kontrol."""
    if value is not None and CONTROL_CHARS.search(value):
        raise ValueError("tidak boleh memuat karakter kontrol")
    return value


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Contact(StrictModel):
    name: str = Field(min_length=1, max_length=120)
    email: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=40)

    @field_validator("name")
    @classmethod
    def name_shape(cls, value: str) -> str | None:
        return _clean_text(value)

    @field_validator("email")
    @classmethod
    def email_shape(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", value):
            raise ValueError("format email tidak valid")
        return value

    @model_validator(mode="after")
    def at_least_one_channel(self):
        if not self.email and not self.phone:
            raise ValueError("isi email atau nomor telepon kontak tepercaya")
        return self


class PlanCreate(StrictModel):
    trail_id: int = Field(ge=1)
    hiker_name: str = Field(min_length=1, max_length=120)
    start_at: datetime
    expected_down_at: datetime
    tolerance_minutes: int = Field(default=60, ge=0, le=720)
    contact: Contact

    @field_validator("hiker_name")
    @classmethod
    def hiker_shape(cls, value: str) -> str:
        return _clean_text(value)

    @model_validator(mode="after")
    def window_order(self):
        if self.expected_down_at <= self.start_at:
            raise ValueError("expected_down_at harus setelah start_at")
        return self


class CheckinCreate(StrictModel):
    client_event_id: str = Field(min_length=8, max_length=64)
    checked_at: datetime | None = None
    latitude: float | None = Field(default=None, ge=LAT_RANGE[0], le=LAT_RANGE[1])
    longitude: float | None = Field(default=None, ge=LNG_RANGE[0], le=LNG_RANGE[1])
    kind: str = Field(default="manual", max_length=32)

    @field_validator("client_event_id")
    @classmethod
    def event_id_shape(cls, value: str) -> str:
        if not EVENT_ID.match(value):
            raise ValueError("client_event_id harus 8-64 karakter [A-Za-z0-9_-]")
        return value


class SosCreate(StrictModel):
    token: str = Field(min_length=16, max_length=64)
    client_event_id: str = Field(min_length=8, max_length=64)
    latitude: float | None = Field(default=None, ge=LAT_RANGE[0], le=LAT_RANGE[1])
    longitude: float | None = Field(default=None, ge=LNG_RANGE[0], le=LNG_RANGE[1])
    client_time: datetime | None = None

    @field_validator("client_event_id")
    @classmethod
    def event_id_shape(cls, value: str) -> str:
        if not EVENT_ID.match(value):
            raise ValueError("client_event_id harus 8-64 karakter [A-Za-z0-9_-]")
        return value


class LoginRequest(StrictModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=200)

class RegisterRequest(StrictModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=200)
    display_name: str | None = Field(default=None, max_length=120)

    @field_validator("email")
    @classmethod
    def email_shape(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("format email tidak valid")
        return cleaned

    @field_validator("display_name")
    @classmethod
    def display_shape(cls, value: str | None) -> str | None:
        return _clean_text(value)


class TrackPoint(StrictModel):
    """Satu titik jejak GPS; `at` adalah epoch milidetik dari perangkat."""

    lat: float = Field(ge=LAT_RANGE[0], le=LAT_RANGE[1])
    lon: float = Field(ge=LNG_RANGE[0], le=LNG_RANGE[1])
    at: float | None = None


class HikeRecordInput(StrictModel):
    """Catatan satu sesi pendakian yang diunggah dari perangkat."""

    client_record_id: str = Field(min_length=8, max_length=64)
    plan_token: str | None = Field(default=None, max_length=64)
    trail_id: int | None = Field(default=None, ge=1)
    mountain_name: str | None = Field(default=None, max_length=120)
    trail_name: str | None = Field(default=None, max_length=160)
    started_at: datetime | None = None
    ended_at: datetime | None = None
    track: list[TrackPoint] = Field(default_factory=list, max_length=4000)
    stats: dict[str, float] = Field(default_factory=dict)

    @field_validator("client_record_id")
    @classmethod
    def record_id_shape(cls, value: str) -> str:
        if not EVENT_ID.match(value):
            raise ValueError("client_record_id harus 8-64 karakter [A-Za-z0-9_-]")
        return value

    @field_validator("mountain_name", "trail_name")
    @classmethod
    def name_shape(cls, value: str | None) -> str | None:
        return _clean_text(value)

    @model_validator(mode="after")
    def window_order(self):
        if self.ended_at and self.started_at and self.ended_at < self.started_at:
            raise ValueError("ended_at harus setelah started_at")
        return self


class TrailClosure(StrictModel):
    closed: bool
    reason: str | None = Field(default=None, max_length=255)

    @field_validator("reason")
    @classmethod
    def reason_shape(cls, value: str | None) -> str | None:
        return _clean_text(value)


class PushKeys(StrictModel):
    p256dh: str = Field(min_length=20, max_length=200)
    auth: str = Field(min_length=8, max_length=80)


# Layanan push resmi peramban: FCM (Chrome/Edge), Mozilla, WNS, Apple.
PUSH_HOST_SUFFIXES = (
    "push.apple.com",
    "push.services.mozilla.com",
    "fcm.googleapis.com",
    "notify.windows.com",
)


class PushPoint(StrictModel):
    lat: float = Field(ge=LAT_RANGE[0], le=LAT_RANGE[1])
    lon: float = Field(ge=LNG_RANGE[0], le=LNG_RANGE[1])


class PushSubscribeInput(StrictModel):
    """Langganan Web Push dari satu perangkat."""

    endpoint: str = Field(min_length=20, max_length=1000)
    keys: PushKeys
    position: PushPoint | None = None

    @field_validator("endpoint")
    @classmethod
    def endpoint_shape(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned.startswith("https://"):
            raise ValueError("endpoint harus URL https")
        host = urlparse(cleaned).hostname or ""
        if not any(host == suffix or host.endswith(f".{suffix}") for suffix in PUSH_HOST_SUFFIXES):
            # Hanya layanan push resmi yang boleh: mencegah server dipakai
            # memanggil host sembarang (SSRF) lewat endpoint palsu.
            raise ValueError("endpoint bukan layanan push yang dikenal")
        return cleaned


class PushPositionInput(StrictModel):
    endpoint: str = Field(min_length=20, max_length=1000)
    lat: float | None = Field(default=None, ge=LAT_RANGE[0], le=LAT_RANGE[1])
    lon: float | None = Field(default=None, ge=LNG_RANGE[0], le=LNG_RANGE[1])


def validate(schema: type[StrictModel]):
    """Kembalikan (model, None) atau (None, respons 422)."""
    payload = request.get_json(silent=True)
    if payload is None:
        return None, (jsonify({"error": "Badan permintaan harus JSON."}), 415)
    try:
        return schema.model_validate(payload), None
    except Exception as exc:  # noqa: BLE001 - ValidationError pydantic (pesan ke klien)
        details = getattr(exc, "errors", list)()
        return None, (
            jsonify(
                {
                    "error": "Input tidak lolos validasi.",
                    "details": [
                        {"field": ".".join(str(part) for part in item.get("loc", [])),
                         "message": item.get("msg")}
                        for item in details
                    ],
                }
            ),
            422,
        )
