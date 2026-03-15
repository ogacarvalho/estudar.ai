import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    generationJob: {
      findMany: vi.fn(),
      updateMany: vi.fn()
    }
  }
}));

vi.mock("@/shared/infra/prisma/client", () => ({
  prisma: prismaMock
}));

import { POST } from "@/app/api/catalog/admin/requeue-failed-jobs/route";

describe("POST /api/catalog/admin/requeue-failed-jobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CATALOG_ADMIN_TOKEN = "secret-token";
  });

  it("rejeita stage invalido", async () => {
    const request = new Request("http://localhost/api/catalog/admin/requeue-failed-jobs", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({
        stage: "invalid_stage"
      })
    });

    const response = await POST(request);
    const json = (await response.json()) as { error?: string };

    expect(response.status).toBe(400);
    expect(json.error).toContain("stage invalido");
  });

  it("retorna vazio quando nao ha jobs elegiveis", async () => {
    prismaMock.generationJob.findMany.mockResolvedValueOnce([]);

    const request = new Request("http://localhost/api/catalog/admin/requeue-failed-jobs", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({
        stage: "lesson_content"
      })
    });

    const response = await POST(request);
    const json = (await response.json()) as { scanned: number; requeued: number };

    expect(response.status).toBe(200);
    expect(json.scanned).toBe(0);
    expect(json.requeued).toBe(0);
  });

  it("reencaminha jobs falhos para pending", async () => {
    prismaMock.generationJob.findMany.mockResolvedValueOnce([
      {
        id: "job_1",
        stage: "lesson_content",
        targetType: "lesson",
        status: "failed"
      },
      {
        id: "job_2",
        stage: "tts",
        targetType: "lesson",
        status: "failed"
      }
    ]);
    prismaMock.generationJob.updateMany.mockResolvedValueOnce({ count: 2 });

    const request = new Request("http://localhost/api/catalog/admin/requeue-failed-jobs", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({
        includeCanceled: true,
        resetAttempts: true
      })
    });

    const response = await POST(request);
    const json = (await response.json()) as { scanned: number; requeued: number; byStageTarget: Record<string, number> };

    expect(response.status).toBe(200);
    expect(json.scanned).toBe(2);
    expect(json.requeued).toBe(2);
    expect(json.byStageTarget["lesson_content:lesson"]).toBe(1);
    expect(prismaMock.generationJob.updateMany).toHaveBeenCalledTimes(1);
  });
});
