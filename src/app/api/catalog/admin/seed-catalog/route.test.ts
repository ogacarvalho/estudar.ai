import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    category: {
      findUnique: vi.fn()
    },
    courseFamily: {
      findUnique: vi.fn(),
      upsert: vi.fn()
    },
    courseFamilyCategory: {
      upsert: vi.fn()
    },
    courseVariant: {
      findUnique: vi.fn(),
      upsert: vi.fn()
    },
    generationJob: {
      create: vi.fn()
    }
  }
}));

vi.mock("@/shared/infra/prisma/client", () => ({
  prisma: prismaMock
}));

import { POST } from "@/app/api/catalog/admin/seed-catalog/route";

describe("POST /api/catalog/admin/seed-catalog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CATALOG_ADMIN_TOKEN = "secret-token";
  });

  it("rejeita quando topics nao e informado", async () => {
    const request = new Request("http://localhost/api/catalog/admin/seed-catalog", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({
        topics: []
      })
    });

    const response = await POST(request);
    const json = (await response.json()) as { error?: string };

    expect(response.status).toBe(400);
    expect(json.error).toContain("topics obrigatorio");
  });

  it("executa seed basico sem enqueue outline", async () => {
    prismaMock.courseFamily.findUnique.mockResolvedValueOnce(null);
    prismaMock.courseFamily.upsert.mockResolvedValueOnce({ id: "family_1" });
    prismaMock.courseVariant.findUnique.mockResolvedValueOnce(null);
    prismaMock.courseVariant.upsert.mockResolvedValueOnce({ id: "variant_1", currentVersionId: null });

    const request = new Request("http://localhost/api/catalog/admin/seed-catalog", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-admin-token": "secret-token"
      },
      body: JSON.stringify({
        topics: ["TypeScript"],
        languages: ["pt"],
        levels: ["basic"],
        enqueueOutline: false
      })
    });

    const response = await POST(request);
    const json = (await response.json()) as {
      topicCount: number;
      familiesCreated: number;
      variantsCreated: number;
      outlineJobsInserted: number;
    };

    expect(response.status).toBe(200);
    expect(json.topicCount).toBe(1);
    expect(json.familiesCreated).toBe(1);
    expect(json.variantsCreated).toBe(1);
    expect(json.outlineJobsInserted).toBe(0);
    expect(prismaMock.generationJob.create).not.toHaveBeenCalled();
  });
});
