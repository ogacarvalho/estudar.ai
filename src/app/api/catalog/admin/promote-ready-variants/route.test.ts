import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $queryRaw: vi.fn(),
    courseVersion: {
      updateMany: vi.fn()
    }
  }
}));

vi.mock("@/shared/infra/prisma/client", () => ({
  prisma: prismaMock
}));

import { POST } from "@/app/api/catalog/admin/promote-ready-variants/route";

describe("POST /api/catalog/admin/promote-ready-variants", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CATALOG_ADMIN_TOKEN = "secret-token";
  });

  it("rejeita sem token admin", async () => {
    const request = new Request("http://localhost/api/catalog/admin/promote-ready-variants", {
      method: "POST",
      body: JSON.stringify({})
    });

    const response = await POST(request);
    const json = (await response.json()) as { error?: string };

    expect(response.status).toBe(400);
    expect(json.error).toContain("Token administrativo invalido");
  });

  it("retorna dryRun com candidatos sem promover", async () => {
    prismaMock.$queryRaw.mockResolvedValueOnce([
      {
        variant_id: "v1",
        variant_title: "Curso A",
        version_id: "cv1",
        total_lessons: 10,
        lessons_with_content: 7
      }
    ]);

    const request = new Request("http://localhost/api/catalog/admin/promote-ready-variants", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({
        dryRun: true,
        minCoveragePercent: 60
      })
    });

    const response = await POST(request);
    const json = (await response.json()) as { dryRun: boolean; scannedCandidates: number };

    expect(response.status).toBe(200);
    expect(json.dryRun).toBe(true);
    expect(json.scannedCandidates).toBe(1);
    expect(prismaMock.courseVersion.updateMany).not.toHaveBeenCalled();
  });

  it("promove variantes quando dryRun=false", async () => {
    prismaMock.$queryRaw.mockResolvedValueOnce([
      {
        variant_id: "v1",
        variant_title: "Curso A",
        version_id: "cv1",
        total_lessons: 10,
        lessons_with_content: 10
      }
    ]);
    prismaMock.courseVersion.updateMany.mockResolvedValueOnce({ count: 1 });

    const request = new Request("http://localhost/api/catalog/admin/promote-ready-variants", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({
        dryRun: false,
        minCoveragePercent: 80
      })
    });

    const response = await POST(request);
    const json = (await response.json()) as { dryRun: boolean; promoted: number };

    expect(response.status).toBe(200);
    expect(json.dryRun).toBe(false);
    expect(json.promoted).toBe(1);
    expect(prismaMock.courseVersion.updateMany).toHaveBeenCalledTimes(1);
  });
});
