import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiError, apiFetch, clearManagerToken, getManagerToken, setManagerToken } from "./api"

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
}

afterEach(() => {
  vi.unstubAllGlobals()
  clearManagerToken()
})

describe("apiFetch", () => {
  it("memanggil /api dan mengembalikan JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: [1, 2] }))
    vi.stubGlobal("fetch", fetchMock)
    await expect(apiFetch("/api/volcanoes")).resolves.toEqual({ data: [1, 2] })
    expect(fetchMock).toHaveBeenCalledWith("/api/volcanoes", expect.objectContaining({ headers: expect.any(Object) }))
  })

  it("melempar ApiError dengan pesan server", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ error: "Gunung tidak ditemukan" }, 404)))
    const error = await apiFetch("/api/volcanoes/XXX").catch((value: unknown) => value)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(404)
    expect((error as ApiError).message).toBe("Gunung tidak ditemukan")
  })

  it("menyertakan token pengelola bila ada", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: {} }))
    vi.stubGlobal("fetch", fetchMock)
    setManagerToken("token-uji")
    expect(getManagerToken()).toBe("token-uji")
    await apiFetch("/api/manager/overview", { auth: true })
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>
    expect(headers.Authorization).toBe("Bearer token-uji")
  })

  it("menerjemahkan kegagalan jaringan", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")))
    await expect(apiFetch("/api/volcanoes")).rejects.toBeInstanceOf(ApiError)
  })
})
