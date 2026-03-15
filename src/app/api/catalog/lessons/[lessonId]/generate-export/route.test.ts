import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    catalogLesson: {
      findUnique: vi.fn()
    },
    asset: {
      findFirst: vi.fn()
    },
    generationJob: {
      create: vi.fn(),
      findFirst: vi.fn()
    }
  }
}));

vi.mock("@/shared/infra/prisma/client", () => ({
  prisma: prismaMock
}));

import { POST } from "@/app/api/catalog/lessons/[lessonId]/generate-export/route";

describe("POST /api/catalog/lessons/:lessonId/generate-export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("retorna already_generated quando existe asset com publicUrl", async () => {
    prismaMock.catalogLesson.findUnique.mockResolvedValueOnce({
      id: "lesson_1",
      content: { markdown: "# Aula" }
    });

    prismaMock.asset.findFirst.mockResolvedValueOnce({
      id: "asset_1",
      publicUrl: "https://cdn.example.com/generated-assets/lesson_1.pdf"
    });

    const request = new Request("http://localhost/api/catalog/lessons/lesson_1/generate-export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ format: "pdf" })
    });

    const response = await POST(request, { params: Promise.resolve({ lessonId: "lesson_1" }) });
    const json = (await response.json()) as { status?: string; assetUrl?: string };

    expect(response.status).toBe(200);
    expect(json.status).toBe("already_generated");
    expect(json.assetUrl).toBe("https://cdn.example.com/generated-assets/lesson_1.pdf");
    expect(prismaMock.generationJob.create).not.toHaveBeenCalled();
  });

  it("enfileira job quando asset existente nao possui publicUrl", async () => {
    prismaMock.catalogLesson.findUnique.mockResolvedValueOnce({
      id: "lesson_2",
      content: { markdown: "# Aula 2" }
    });

    prismaMock.asset.findFirst.mockResolvedValueOnce(null);

    prismaMock.generationJob.create.mockResolvedValueOnce({
      id: "job_1",
      status: "pending"
    });

    const request = new Request("http://localhost/api/catalog/lessons/lesson_2/generate-export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ format: "epub" })
    });

    const response = await POST(request, { params: Promise.resolve({ lessonId: "lesson_2" }) });
    const json = (await response.json()) as { job?: { id: string }; format?: string };

    expect(response.status).toBe(202);
    expect(json.job?.id).toBe("job_1");
    expect(json.format).toBe("epub");
    expect(prismaMock.generationJob.create).toHaveBeenCalledTimes(1);
  });
});
