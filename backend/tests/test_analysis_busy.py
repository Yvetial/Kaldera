"""Kontrak endpoint analisis: tidak pernah menolak dengan galat server.

Saat semua slot analisis terpakai, respons tetap 200 dalam bentuk ringkas
(`busy: true`) berisi status resmi MAGMA, sehingga kartu hover tidak pernah
menerima 5xx dan tetap bisa menampilkan data resmi terbaru.
"""

from app.api import analysis as module


def test_analysis_returns_busy_payload_when_slots_exhausted(client, seeded, monkeypatch):
    monkeypatch.setattr(module, "_ANALYSIS_WAIT_SECONDS", 0.05)
    # Isi seluruh slot agar jalur "busy" terpicu tanpa menunggu delapan detik.
    taken = 0
    while module._ANALYSIS_SLOTS.acquire(blocking=False):
        taken += 1
    assert taken > 0
    try:
        response = client.get("/api/volcanoes/KRA/analysis?hours=6")
    finally:
        for _ in range(taken):
            module._ANALYSIS_SLOTS.release()

    assert response.status_code == 200
    body = response.get_json()
    assert body["data"]["busy"] is True
    assert body["data"]["level"] is not None
    assert body["data"]["magma"]["latest_var"] is not None
    assert body["data"]["weather"]["points"] == []
    assert "padat" in body["data"]["weather"]["error"]
    # Blok kesegaran wajib tetap ada, di dalam data dan di tingkat atas.
    for scope in (body, body["data"]):
        assert scope["source"]
        assert "fetched_at" in scope
        assert "stale" in scope
    assert body["data"]["kaldera"]["factors"] == []
    assert body["data"]["kaldera"]["model_available"] is False


def test_unknown_volcano_is_404(client, seeded):
    response = client.get("/api/volcanoes/ZZZ/analysis")
    assert response.status_code == 404
