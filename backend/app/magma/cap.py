"""Parser CAP v1.2 dan Atom feed MAGMA (`/api/public/cap/*`)."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from typing import Any

from ..utils import parse_datetime


def _local_name(element: ET.Element) -> str:
    return element.tag.rsplit("}", 1)[-1]


def _find(parent: ET.Element, name: str) -> ET.Element | None:
    for child in parent:
        if _local_name(child) == name:
            return child
    return None


def _text(parent: ET.Element, name: str) -> str | None:
    child = _find(parent, name)
    if child is None or child.text is None:
        return None
    return child.text.strip()


def _parameters(info: ET.Element) -> dict[str, str]:
    parameters: dict[str, str] = {}
    for child in info:
        if _local_name(child) != "parameter":
            continue
        key = _text(child, "valueName")
        if key:
            parameters[key] = _text(child, "value") or ""
    return parameters


def parse_feed(xml_text: str) -> list[dict]:
    """Atom feed -> daftar entri VEN/VONA (tanpa mengunduh isi CAP)."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        raise ValueError("CAP feed bukan XML yang valid.") from None

    entries = []
    for element in root.iter():
        if _local_name(element) != "entry":
            continue

        identifier = _text(element, "id") or ""
        kind, ref = None, None
        if identifier.startswith("urn:magma:"):
            parts = identifier.split(":", 2)[-1]
            kind, _, ref = parts.partition(":")

        link = None
        for child in element:
            if _local_name(child) == "link":
                link = child.attrib.get("href")
                break

        entries.append(
            {
                "identifier": identifier,
                "kind": kind if kind in {"ven", "vona"} else None,
                "ref": ref or None,
                "title": _text(element, "title"),
                "summary": _text(element, "summary"),
                "sent": _text(element, "updated"),
                "link": link,
            }
        )
    return [entry for entry in entries if entry["kind"] and entry["ref"]]


def parse_alert(xml_text: str) -> dict[str, Any]:
    """Satu dokumen CAP XML -> dict datar siap disimpan."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        raise ValueError("CAP bukan XML yang valid.") from None

    info = _find(root, "info")
    area = _find(info, "area") if info is not None else None
    parameters = _parameters(info) if info is not None else {}

    geocode = None
    if area is not None:
        modulus = _find(area, "geocode")
        if modulus is not None:
            geocode = {
                "valueName": _text(modulus, "valueName"),
                "value": _text(modulus, "value"),
            }

    return {
        "identifier": _text(root, "identifier"),
        "sender": _text(root, "sender"),
        "sent": _text(root, "sent"),
        "sent_at": parse_datetime(_text(root, "sent")),
        "status": _text(root, "status"),
        "msgType": _text(root, "msgType"),
        "scope": _text(root, "scope"),
        "language": _text(info, "language") if info is not None else None,
        "event": _text(info, "event") if info is not None else None,
        "severity": _text(info, "severity") if info is not None else None,
        "certainty": _text(info, "certainty") if info is not None else None,
        "effective": _text(info, "effective") if info is not None else None,
        "expires": _text(info, "expires") if info is not None else None,
        "expires_at": parse_datetime(_text(info, "expires")) if info is not None else None,
        "headline": _text(info, "headline") if info is not None else None,
        "description": _text(info, "description") if info is not None else None,
        "instruction": _text(info, "instruction") if info is not None else None,
        "web": _text(info, "web") if info is not None else None,
        "parameters": parameters,
        "area": {
            "description": _text(area, "areaDesc"),
            "circle": _text(area, "circle"),
            "geocode": geocode,
        }
        if area is not None
        else None,
    }


def alert_from_feed_entry(entry: dict, xml_text: str) -> dict:
    """Gabungkan metadata feed dengan isi CAP (immutable per notis)."""
    alert = parse_alert(xml_text)
    alert.setdefault("kind", entry.get("kind"))
    alert.setdefault("ref", entry.get("ref"))
    return alert
