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

import { POST } from "@/app/api/catalog/admin/requeue-stuck-jobs/route";

describe("POST /api/catalog/admin/requeue-stuck-jobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CATALOG_ADMIN_TOKEN = "secret-token";
  });

  it("rejeita sem token admin", async () => {
    const request = new Request("http://localhost/api/catalog/admin/requeue-stuck-jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({})
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("retorna zero quando nao encontra jobs travados", async () => {
    prismaMock.generationJob.findMany.mockResolvedValueOnce([]);

    const request = new Request("http://localhost/api/catalog/admin/requeue-stuck-jobs", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({ lockTimeoutMinutes: 45, limit: 100 })
    });

    const response = await POST(request);
    const json = (await response.json()) as { scanned?: number; requeued?: number };

    expect(response.status).toBe(200);
    expect(json.scanned).toBe(0);
    expect(json.requeued).toBe(0);
    expect(prismaMock.generationJob.updateMany).not.toHaveBeenCalled();
  });

  it("reencaminha jobs running com lock expirado", async () => {
    prismaMock.generationJob.findMany.mockResolvedValueOnce([
      {
        id: "job_1",
        stage: "lesson_content",
        targetType: "lesson",
        targetId: "lesson_1",
        attempts: 2,
        maxAttempts: 5,
        lockedAt: new Date(Date.now() - 60 * 60 * 1000),
        lockedBy: "worker-a"
      },
      {
        id: "job_2",
        stage: "outline",
        targetType: "course_variant",
        targetId: "variant_1",
        attempts: 1,
        maxAttempts: 5,
        lockedAt: new Date(Date.now() - 70 * 60 * 1000),
        lockedBy: "worker-b"
      }
    ]);

    prismaMock.generationJob.updateMany.mockResolvedValueOnce({ count: 2 });

    const request = new Request("http://localhost/api/catalog/admin/requeue-stuck-jobs", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({
        stage: "lesson_content",
        targetType: "lesson",
        lockTimeoutMinutes: 30,
        limit: 200
      })
    });

    const response = await POST(request);
    const json = (await response.json()) as {
      scanned?: number;
      requeued?: number;
      byStageTarget?: Record<string, number>;
    };

    expect(response.status).toBe(200);
    expect(json.scanned).toBe(2);
    expect(json.requeued).toBe(2);
    expect(prismaMock.generationJob.updateMany).toHaveBeenCalledTimes(1);
    expect(json.byStageTarget?.["lesson_content:lesson"]).toBe(1);
  });
});
