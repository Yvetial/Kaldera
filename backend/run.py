"""Entrypoint pengembangan.

Jalankan dari direktori backend:
    python run.py

Di produksi gunakan WSGI server (mis. gunicorn) dengan satu worker penjadwal,
dan simpan batas laju di penyimpanan bersama (RATELIMIT_STORAGE_URI).
"""

from __future__ import annotations

import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    # Debug hanya bila diminta eksplisit: Werkzeug debugger tidak boleh aktif
    # di demo publik (console interaktif = eksekusi kode).
    debug = os.getenv("FLASK_DEBUG", "").strip().lower() in {"1", "true", "yes", "on"}
    # use_reloader=False: reloader menjalankan create_app dua kali dan bisa
    # menduplikasi penjadwal MAGMA.
    app.run(
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "5000")),
        debug=debug,
        use_reloader=False,
    )
