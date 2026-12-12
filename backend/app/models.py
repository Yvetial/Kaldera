"""Model data KALDERA (Plan §8).

Semua waktu disimpan sebagai naive UTC. ID eksternal (kode gunung, noticenumber,
uuid, kode wilayah BPS) disimpan sebagai string.
"""

from __future__ import annotations

from datetime import datetime

from .extensions import db
from .utils import iso, utcnow


def _json_safe(value):
    if isinstance(value, dict):
        return {k: _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(v) for v in value]
    if isinstance(value, datetime):
        return iso(value)
    return value


class SerializerMixin:
    """Serialisasi kolom sederhana, tanpa field rahasia."""

    def to_dict(self, exclude: tuple[str, ...] = ()) -> dict:
        data = {}
        for column in self.__table__.columns:
            if column.name in exclude:
                continue
            data[column.name] = _json_safe(getattr(self, column.name))
        return data


class Volcano(db.Model, SerializerMixin):
    __tablename__ = "volcano"

    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(8), unique=True, nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False)
    province = db.Column(db.String(120))
    regency = db.Column(db.String(120))
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    elevation_m = db.Column(db.Float)
    smithsonian_id = db.Column(db.Integer)
    level = db.Column(db.Integer)
    level_label = db.Column(db.String(80))
    level_since = db.Column(db.Date)
    fetched_at = db.Column(db.DateTime)
    raw = db.Column(db.JSON)


class VarReport(db.Model, SerializerMixin):
    __tablename__ = "var_report"

    id = db.Column(db.Integer, primary_key=True)
    volcano_code = db.Column(db.String(8), nullable=False, index=True)
    noticenumber = db.Column(db.String(32), unique=True, nullable=False)
    tanggal = db.Column(db.Date)
    level = db.Column(db.Integer)
    recommendation = db.Column(db.Text)
    visual = db.Column(db.JSON)
    seismicity = db.Column(db.JSON)
    raw = db.Column(db.JSON)
    fetched_at = db.Column(db.DateTime, default=utcnow)
    __table_args__ = (
        db.Index("ix_var_code_date", "volcano_code", "tanggal"),
    )


class VenEvent(db.Model, SerializerMixin):
    __tablename__ = "ven_event"

    id = db.Column(db.Integer, primary_key=True)
    uuid = db.Column(db.String(64), unique=True, nullable=False)
    volcano_code = db.Column(db.String(8), index=True)
    local_datetime = db.Column(db.DateTime)
    iso_datetime = db.Column(db.DateTime)
    time_zone = db.Column(db.String(8))
    level_label = db.Column(db.String(80))
    recommendation = db.Column(db.Text)
    description = db.Column(db.JSON)
    raw = db.Column(db.JSON)
    fetched_at = db.Column(db.DateTime, default=utcnow)
    __table_args__ = (
        db.Index("ix_ven_code_time", "volcano_code", "local_datetime"),
    )


class VonaNotice(db.Model, SerializerMixin):
    __tablename__ = "vona_notice"

    id = db.Column(db.Integer, primary_key=True)
    uuid = db.Column(db.String(64), unique=True, nullable=False)
    noticenumber = db.Column(db.String(32), unique=True, nullable=False)
    volcano_code = db.Column(db.String(8), index=True)
    volcano_name = db.Column(db.String(120))
    smithsonian_id = db.Column(db.Integer)
    color_code = db.Column(db.String(16))
    issued_utc = db.Column(db.DateTime)
    description = db.Column(db.Text)
    raw = db.Column(db.JSON)
    fetched_at = db.Column(db.DateTime, default=utcnow)
    __table_args__ = (
        db.Index("ix_vona_code_time", "volcano_code", "issued_utc"),
    )


class CapAlert(db.Model, SerializerMixin):
    __tablename__ = "cap_alert"

    id = db.Column(db.Integer, primary_key=True)
    identifier = db.Column(db.String(80), unique=True, nullable=False)
    kind = db.Column(db.String(8), nullable=False)  # ven | vona
    title = db.Column(db.String(255))
    summary = db.Column(db.Text)
    sent = db.Column(db.DateTime)
    expires = db.Column(db.DateTime)
    link = db.Column(db.String(500))
    raw_xml = db.Column(db.Text)
    notified = db.Column(db.Boolean, default=False)
    fetched_at = db.Column(db.DateTime, default=utcnow)
    __table_args__ = (db.Index("ix_cap_sent", "sent"),)


class RemoteRecord(db.Model, SerializerMixin):
    """Item MAGMA non-inti (press, gerakan tanah, gempa, visual, statistik).

    Satu tabel generik agar endpoint P1 dapat ditambah tanpa migrasi baru;
    `kind` membedakan domain, `ref` adalah ID stabil dari sumber (UUID/natural
    key), dan `occurred_at` dipakai untuk urutan terbaru.
    """

    __tablename__ = "remote_record"

    id = db.Column(db.Integer, primary_key=True)
    kind = db.Column(db.String(32), nullable=False)
    ref = db.Column(db.String(120), nullable=False)
    volcano_code = db.Column(db.String(8), index=True)
    occurred_at = db.Column(db.DateTime)
    title = db.Column(db.String(300))
    payload = db.Column(db.JSON)
    fetched_at = db.Column(db.DateTime, default=utcnow)
    __table_args__ = (
        db.UniqueConstraint("kind", "ref", name="uq_remote_kind_ref"),
        db.Index("ix_remote_kind_time", "kind", "occurred_at"),
        db.Index("ix_remote_code_kind", "volcano_code", "kind"),
    )


class Mountain(db.Model, SerializerMixin):
    __tablename__ = "mountain"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), unique=True, nullable=False)
    magma_code = db.Column(db.String(8), index=True)
    bbox = db.Column(db.JSON)  # [west, south, east, north]
    package_version = db.Column(db.String(32))
    created_at = db.Column(db.DateTime, default=utcnow)


class Trail(db.Model, SerializerMixin):
    __tablename__ = "trail"

    id = db.Column(db.Integer, primary_key=True)
    mountain_id = db.Column(db.Integer, db.ForeignKey("mountain.id"), nullable=False)
    name = db.Column(db.String(160), nullable=False)
    geometry = db.Column(db.JSON)  # daftar [lat, lon]
    distance_km = db.Column(db.Float)
    ascent_m = db.Column(db.Float)
    data_source = db.Column(db.String(200))
    verified_at = db.Column(db.Date)
    bmkg_adm4 = db.Column(db.String(16))  # kode wilayah tingkat IV, opsional
    closed_by_manager = db.Column(db.Boolean, default=False)
    closed_reason = db.Column(db.String(255))
    closed_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=utcnow)

    mountain = db.relationship("Mountain", backref="trails")
    exposure_points = db.relationship("TrailExposure", backref="trail", lazy="dynamic")


class TrailExposure(db.Model, SerializerMixin):
    __tablename__ = "trail_exposure"

    id = db.Column(db.Integer, primary_key=True)
    trail_id = db.Column(db.Integer, db.ForeignKey("trail.id"), nullable=False, index=True)
    point_index = db.Column(db.Integer, nullable=False)
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    krb_level = db.Column(db.Integer)  # 1-3 dari my-location, 0 = di luar KRB
    ground_movement_zone = db.Column(db.String(80))
    earthquake_zone = db.Column(db.String(160))
    tsunami_zone = db.Column(db.String(160))
    computed_at = db.Column(db.DateTime, default=utcnow)


class Poi(db.Model, SerializerMixin):
    __tablename__ = "poi"

    id = db.Column(db.Integer, primary_key=True)
    trail_id = db.Column(db.Integer, db.ForeignKey("trail.id"), index=True)
    mountain_id = db.Column(db.Integer, db.ForeignKey("mountain.id"), index=True)
    kind = db.Column(db.String(32), nullable=False)  # checkpoint|pos|evacuation|water
    name = db.Column(db.String(160))
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    validation_status = db.Column(db.String(32))  # verified|sample|unverified
    source = db.Column(db.String(200))


class WeatherCache(db.Model, SerializerMixin):
    __tablename__ = "weather_cache"

    id = db.Column(db.Integer, primary_key=True)
    source = db.Column(db.String(32), nullable=False)  # bmkg | openmeteo
    point_key = db.Column(db.String(120), nullable=False, index=True)
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    elevation_m = db.Column(db.Float)
    payload = db.Column(db.JSON)
    issued_at = db.Column(db.DateTime)
    fetched_at = db.Column(db.DateTime, default=utcnow)
    __table_args__ = (
        db.Index("ix_weather_source_key", "source", "point_key"),
    )


class ClimateProb(db.Model, SerializerMixin):
    __tablename__ = "climate_prob"

    id = db.Column(db.Integer, primary_key=True)
    volcano_code = db.Column(db.String(8), index=True, nullable=False)
    month = db.Column(db.Integer, nullable=False)
    hour = db.Column(db.Integer, nullable=False)
    heavy_rain_prob = db.Column(db.Float)
    strong_wind_prob = db.Column(db.Float)
    model_version = db.Column(db.String(32))
    __table_args__ = (
        db.UniqueConstraint("volcano_code", "month", "hour", "model_version"),
    )


class HikePlan(db.Model, SerializerMixin):
    __tablename__ = "hike_plan"

    id = db.Column(db.Integer, primary_key=True)
    token = db.Column(db.String(64), unique=True, nullable=False, index=True)
    trail_id = db.Column(db.Integer, db.ForeignKey("trail.id"), nullable=False)
    hiker_name = db.Column(db.String(120))
    contact_name = db.Column(db.String(120))
    contact_email = db.Column(db.String(200))
    contact_phone = db.Column(db.String(40))
    start_at = db.Column(db.DateTime, nullable=False)
    expected_down_at = db.Column(db.DateTime, nullable=False)
    tolerance_minutes = db.Column(db.Integer, default=60)
    status = db.Column(db.String(24), default="active")  # active|closed|overdue
    last_known_lat = db.Column(db.Float)
    last_known_lon = db.Column(db.Float)
    last_known_at = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=utcnow)
    closed_at = db.Column(db.DateTime)
    overdue_notified_at = db.Column(db.DateTime)

    trail = db.relationship("Trail")
    __table_args__ = (
        db.Index("ix_plan_status_deadline", "status", "expected_down_at"),
    )


class Checkin(db.Model, SerializerMixin):
    __tablename__ = "checkin"

    id = db.Column(db.Integer, primary_key=True)
    plan_id = db.Column(db.Integer, db.ForeignKey("hike_plan.id"), nullable=False, index=True)
    client_event_id = db.Column(db.String(64), nullable=False)
    checked_at = db.Column(db.DateTime)
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    kind = db.Column(db.String(32), default="manual")
    received_at = db.Column(db.DateTime, default=utcnow)
    __table_args__ = (
        db.UniqueConstraint("plan_id", "client_event_id"),
        db.Index("ix_checkin_plan_time", "plan_id", "checked_at"),
    )


class SosEvent(db.Model, SerializerMixin):
    __tablename__ = "sos_event"

    id = db.Column(db.Integer, primary_key=True)
    plan_id = db.Column(db.Integer, db.ForeignKey("hike_plan.id"), nullable=False, index=True)
    client_event_id = db.Column(db.String(64), nullable=False)
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    client_time = db.Column(db.DateTime)
    received_at = db.Column(db.DateTime, default=utcnow)
    status = db.Column(db.String(40), default="received")  # received|forwarded|closed
    plan = db.relationship("HikePlan")
    __table_args__ = (db.UniqueConstraint("plan_id", "client_event_id"),)


class ManagerUser(db.Model, SerializerMixin):
    __tablename__ = "manager_user"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(200), unique=True, nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(32), default="manager")
    volcano_codes = db.Column(db.JSON, default=list)
    created_at = db.Column(db.DateTime, default=utcnow)

    def to_dict(self, exclude: tuple[str, ...] = ()) -> dict:
        return super().to_dict(exclude=("password_hash",))

class HikerAccount(db.Model, SerializerMixin):
    """Akun pendaki: menyimpan riwayat pendakian agar bisa disinkronkan.

    Akun ini tidak memberi hak pengelola dan tidak menyentuh data kebencanaan;
    fungsinya hanya menyimpan catatan perjalanan milik pendaki sendiri.
    """

    __tablename__ = "hiker_account"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(200), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    display_name = db.Column(db.String(120))
    created_at = db.Column(db.DateTime, default=utcnow)

    def to_dict(self, exclude: tuple[str, ...] = ()) -> dict:
        return super().to_dict(exclude=("password_hash",))


class HikeRecord(db.Model, SerializerMixin):
    """Satu sesi pendakian milik akun.

    `client_record_id` dibuat di perangkat sehingga unggahan berulang (misalnya
    setelah offline) bersifat idempoten: satu sesi hanya tersimpan sekali.
    """

    __tablename__ = "hike_record"

    id = db.Column(db.Integer, primary_key=True)
    account_id = db.Column(
        db.Integer, db.ForeignKey("hiker_account.id"), nullable=False, index=True
    )
    client_record_id = db.Column(db.String(64), nullable=False)
    plan_token = db.Column(db.String(64))
    trail_id = db.Column(db.Integer)
    mountain_name = db.Column(db.String(120))
    trail_name = db.Column(db.String(160))
    started_at = db.Column(db.DateTime)
    ended_at = db.Column(db.DateTime)
    track = db.Column(db.JSON, default=list)
    stats = db.Column(db.JSON, default=dict)
    created_at = db.Column(db.DateTime, default=utcnow)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)
    __table_args__ = (
        db.UniqueConstraint("account_id", "client_record_id"),
        db.Index("ix_hike_account_started", "account_id", "started_at"),
    )


class PushSubscription(db.Model, SerializerMixin):
    """Langganan Web Push satu perangkat.

    `endpoint` berasal dari browser dan unik per langganan. Posisi kasar
    (dibulatkan klien) hanya dipakai untuk menilai jangkauan pemberitahuan
    KALDERA, bukan untuk menetapkan daerah aman. `state` menyimpan riwayat
    singkat (kunci peringatan yang sudah dikirim dan level gunung terakhir)
    agar notifikasi tidak berulang.
    """

    __tablename__ = "push_subscription"

    id = db.Column(db.Integer, primary_key=True)
    endpoint = db.Column(db.Text, unique=True, nullable=False)
    p256dh = db.Column(db.Text, nullable=False)
    auth = db.Column(db.Text, nullable=False)
    latitude = db.Column(db.Float)
    longitude = db.Column(db.Float)
    state = db.Column(db.JSON, default=dict)
    created_at = db.Column(db.DateTime, default=utcnow)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow)
    last_push_at = db.Column(db.DateTime)
    last_error = db.Column(db.String(200))

    @property
    def has_position(self) -> bool:
        return self.latitude is not None and self.longitude is not None
