"use client";

import { useEffect, useMemo, useState } from "react";
import type { LessonContent, LessonImageAsset } from "@/lib/types/lesson";
import type { AIProviderName, LessonNodeItem } from "@/components/step/types";
import { mergeGeneratedNodeData } from "@/components/step/hooks/step-learning-flow.mapper";

type UseStepLearningFlowInput = {
  stepId: string;
  courseId: string;
  aiProvider: AIProviderName;
  aiModel: string;
  initialNodes: LessonNodeItem[];
  isCompleted: boolean;
  isUnlocked: boolean;
  onError: (message: string | null) => void;
};

const UNEXPECTED_ERROR = "Erro inesperado.";
const JOB_POLL_INTERVAL_MS = 1500;
const JOB_POLL_TIMEOUT_MS = 10 * 60 * 1000;
const IMAGE_POLL_INTERVAL_MS = 2000;
const IMAGE_POLL_TIMEOUT_MS = 180 * 1000;

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : UNEXPECTED_ERROR;
}

function getAcceptedJobId(response: Response, data: { job?: { id?: string } } | null | undefined): string | null {
  if (response.status !== 202) return null;
  return typeof data?.job?.id === "string" ? data.job.id : null;
}

async function pollGenerationJob(jobId: string): Promise<void> {
  const startedAt = Date.now();

  for (;;) {
    const response = await fetch(`/api/generation-jobs/${jobId}`, { cache: "no-store" });
    const data = (await response.json()) as {
      job?: {
        status: "pending" | "running" | "succeeded" | "failed" | "canceled";
        error?: string | null;
        lastError?: string | null;
      };
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || "Falha ao consultar job de geracao.");
    }

    const status = data.job?.status;
    if (!status) {
      throw new Error("Job de geracao retornou status invalido.");
    }

    if (status === "succeeded") return;

    if (status === "failed" || status === "canceled") {
      throw new Error(data.job?.lastError || data.job?.error || "Job de geracao falhou.");
    }

    if (Date.now() - startedAt > JOB_POLL_TIMEOUT_MS) {
      throw new Error("Tempo limite ao aguardar job de geracao.");
    }

    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_INTERVAL_MS));
  }
}

async function pollLessonNodeImageAsset(nodeId: string): Promise<LessonImageAsset | null> {
  const startedAt = Date.now();

  for (;;) {
    const response = await fetch(`/api/lesson-nodes/${nodeId}/content`, { cache: "no-store" });
    const data = (await response.json()) as {
      imageAsset?: LessonImageAsset | null;
      imageGeneration?: { status?: "none" | "pending" | "processing" | "succeeded" | "failed"; error?: string | null };
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || "Falha ao consultar asset da subetapa.");
    }

    if (data.imageAsset?.url) {
      return data.imageAsset;
    }

    if (data.imageGeneration?.status === "failed") {
      throw new Error(data.imageGeneration.error || "Falha ao gerar imagem da subetapa.");
    }

    if (Date.now() - startedAt > IMAGE_POLL_TIMEOUT_MS) {
      return null;
    }

    await new Promise((resolve) => setTimeout(resolve, IMAGE_POLL_INTERVAL_MS));
  }
}

function logOptionalImageFailure(input: { nodeId: string; reason: string }) {
  console.warn(`[optional-image] node=${input.nodeId} reason=${input.reason}`);
}

export function useStepLearningFlow(input: UseStepLearningFlowInput) {
  const [nodes, setNodes] = useState<LessonNodeItem[]>(input.initialNodes);
  const [loadingNodes, setLoadingNodes] = useState(false);
  const [generatingNodeId, setGeneratingNodeId] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);

  const allNodesHaveContent = useMemo(
    () => nodes.length > 0 && nodes.every((node) => Boolean(node.content)),
    [nodes]
  );

  const {
    stepId,
    aiProvider,
    aiModel,
    isCompleted,
    isUnlocked,
    onError
  } = input;

  async function requestGenerateAsset(nodeId: string): Promise<{ asset?: LessonImageAsset; skipped?: string; error?: string }> {
    const response = await fetch(`/api/lesson-nodes/${nodeId}/generate-asset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    const data = (await response.json()) as { asset?: LessonImageAsset; skipped?: string; error?: string };
    if (!response.ok) {
      throw new Error(data.error || "Falha ao gerar imagem.");
    }
    return data;
  }

  useEffect(() => {
    async function ensureLessonNodes() {
      if (!isUnlocked || nodes.length > 0) return;

      setLoadingNodes(true);
      onError(null);

      try {
        const response = await fetch(`/api/steps/${stepId}/generate-substeps`, {
          method: "POST"
        });

        const data = (await response.json()) as {
          lessonNodes?: Array<{
            id: string;
            title: string;
            objective: string;
            order: number;
            depth: "light" | "normal" | "deep";
            expectedConcepts?: unknown;
            content?: { contentJson?: LessonContent | null } | null;
            imageAsset?: LessonImageAsset | null;
          }>;
          error?: string;
          job?: { id: string };
        };

        if (!response.ok) {
          throw new Error(data.error || "Falha ao gerar subetapas.");
        }

        const acceptedJobId = getAcceptedJobId(response, data);
        if (acceptedJobId) {
          await pollGenerationJob(acceptedJobId);
          const refreshed = await fetch(`/api/steps/${stepId}/lesson-nodes`, { cache: "no-store" });
          const refreshedData = (await refreshed.json()) as typeof data;
          if (!refreshed.ok) {
            throw new Error(refreshedData.error || "Falha ao carregar subetapas geradas.");
          }
          setNodes(
            (refreshedData.lessonNodes || []).map((node) => ({
              id: node.id,
              title: node.title,
              objective: node.objective,
              order: node.order,
              depth: node.depth,
              expectedConcepts: Array.isArray(node.expectedConcepts)
                ? node.expectedConcepts.map((item) => String(item))
                : [],
              content: (node.content?.contentJson as LessonContent | null) ?? null,
              imageAsset: node.imageAsset ?? null
            }))
          );
          return;
        }

        setNodes(
          (data.lessonNodes || []).map((node) => ({
            id: node.id,
            title: node.title,
            objective: node.objective,
            order: node.order,
            depth: node.depth,
            expectedConcepts: Array.isArray(node.expectedConcepts)
              ? node.expectedConcepts.map((item) => String(item))
              : [],
            content: (node.content?.contentJson as LessonContent | null) ?? null,
            imageAsset: node.imageAsset ?? null
          }))
        );
      } catch (generationError) {
        onError(messageFromError(generationError));
      } finally {
        setLoadingNodes(false);
      }
    }

    void ensureLessonNodes();
  }, [isUnlocked, nodes.length, onError, stepId]);

  async function handleGenerateNodeContent(nodeId: string) {
    if (loadingNodes || generatingNodeId === nodeId) return;
    setGeneratingNodeId(nodeId);
    onError(null);

    try {
      const response = await fetch(`/api/lesson-nodes/${nodeId}/generate-content`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ai: { provider: aiProvider, model: aiModel } })
      });

      const data = (await response.json()) as {
        content?: { contentJson?: LessonContent | null };
        imageAsset?: LessonImageAsset | null;
        imagePlan?: { shouldGenerate?: boolean };
        job?: { id: string };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Falha ao gerar conteudo da subetapa.");
      }

      const shouldWaitImage = data.imagePlan?.shouldGenerate === true;
      const acceptedJobId = getAcceptedJobId(response, data);
      if (acceptedJobId) {
        await pollGenerationJob(acceptedJobId);
        const refreshed = await fetch(`/api/lesson-nodes/${nodeId}/content`, { cache: "no-store" });
        const refreshedData = (await refreshed.json()) as {
          content?: { contentJson?: LessonContent | null } | null;
          imageAsset?: LessonImageAsset | null;
          imageGeneration?: { status?: "none" | "pending" | "processing" | "succeeded" | "failed"; error?: string | null };
          error?: string;
        };
        if (!refreshed.ok) {
          throw new Error(refreshedData.error || "Falha ao carregar conteudo gerado.");
        }
        const refreshedContent = (refreshedData.content?.contentJson as LessonContent | null) ?? null;
        let resolvedImage = refreshedData.imageAsset ?? null;
        const imageStatus = refreshedData.imageGeneration?.status;
        const mustWaitImage = shouldWaitImage || imageStatus === "pending" || imageStatus === "processing";

        if (imageStatus === "failed") {
          throw new Error(refreshedData.imageGeneration?.error || "Falha ao gerar imagem da subetapa.");
        }

        if (mustWaitImage && !resolvedImage?.url) {
          resolvedImage = await pollLessonNodeImageAsset(nodeId);
          if (!resolvedImage?.url) {
            throw new Error("Imagem da subetapa ainda nao ficou pronta. Tente novamente.");
          }
        }

        setNodes((current) =>
          current.map((node) =>
            mergeGeneratedNodeData({
              node,
              targetNodeId: nodeId,
              content: refreshedContent,
              imageAsset: resolvedImage
            })
          )
        );

        return;
      }

      const content = (data.content?.contentJson as LessonContent | null) ?? null;

      if (shouldWaitImage) {
        try {
          const payload = await requestGenerateAsset(nodeId);
          let resolvedImage = payload?.asset?.url ? payload.asset : null;
          if (!resolvedImage && payload?.skipped) {
            logOptionalImageFailure({ nodeId, reason: payload.skipped });
          }

          if (!resolvedImage) {
            resolvedImage = await pollLessonNodeImageAsset(nodeId);
          }

          if (!resolvedImage?.url) {
            throw new Error("Imagem da subetapa ainda nao ficou pronta. Tente novamente.");
          }

          setNodes((current) =>
            current.map((node) =>
              mergeGeneratedNodeData({
                node,
                targetNodeId: nodeId,
                content,
                imageAsset: resolvedImage
              })
            )
          );
        } catch (assetError) {
          throw assetError;
        }
      } else {
        setNodes((current) =>
          current.map((node) =>
            mergeGeneratedNodeData({
              node,
              targetNodeId: nodeId,
              content,
              imageAsset: data.imageAsset ?? null
            })
          )
        );
      }
    } catch (generationError) {
      onError(messageFromError(generationError));
    } finally {
      setGeneratingNodeId(null);
    }
  }

  async function handleComplete() {
    if (loadingNodes || completing || isCompleted || !allNodesHaveContent) return;
    setCompleting(true);
    onError(null);

    try {
      const response = await fetch(`/api/steps/${stepId}/complete`, { method: "POST" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Falha ao concluir etapa.");
      }
    } catch (completeError) {
      onError(messageFromError(completeError));
      throw completeError;
    } finally {
      setCompleting(false);
    }
  }

  return {
    nodes,
    loadingNodes,
    generatingNodeId,
    completing,
    allNodesHaveContent,
    handleGenerateNodeContent,
    handleComplete
  };
}
