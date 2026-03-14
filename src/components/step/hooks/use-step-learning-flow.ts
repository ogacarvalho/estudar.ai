"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : UNEXPECTED_ERROR;
}

export function useStepLearningFlow(input: UseStepLearningFlowInput) {
  const router = useRouter();
  const [nodes, setNodes] = useState<LessonNodeItem[]>(input.initialNodes);
  const [loadingNodes, setLoadingNodes] = useState(false);
  const [generatingNodeId, setGeneratingNodeId] = useState<string | null>(null);
  const [generatingAssetNodeId, setGeneratingAssetNodeId] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);

  const allNodesHaveContent = useMemo(
    () => nodes.length > 0 && nodes.every((node) => Boolean(node.content)),
    [nodes]
  );

  const {
    stepId,
    aiProvider,
    aiModel,
    courseId,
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
        };

        if (!response.ok) {
          throw new Error(data.error || "Falha ao gerar subetapas.");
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
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Falha ao gerar conteudo da subetapa.");
      }

      setNodes((current) =>
        current.map((node) =>
          mergeGeneratedNodeData({
            node,
            targetNodeId: nodeId,
            content: (data.content?.contentJson as LessonContent | null) ?? null,
            imageAsset: data.imageAsset ?? null
          })
        )
      );

      if (data.imagePlan?.shouldGenerate === true) {
        void requestGenerateAsset(nodeId)
          .then((payload) => {
            if (!payload?.asset?.url) {
              if (payload?.skipped && payload.skipped !== "no_pending_asset") onError(`Imagem nao gerada (${payload.skipped}).`);
              return;
            }
            setNodes((current) => current.map((node) => (node.id === nodeId ? { ...node, imageAsset: payload.asset || null } : node)));
          })
          .catch(() => {
            // Falha silenciosa: imagem e opcional.
          });
      }
    } catch (generationError) {
      onError(messageFromError(generationError));
    } finally {
      setGeneratingNodeId(null);
    }
  }

  async function handleGenerateNodeAsset(nodeId: string) {
    if (loadingNodes || generatingAssetNodeId === nodeId) return;
    setGeneratingAssetNodeId(nodeId);
    onError(null);

    try {
      const data = await requestGenerateAsset(nodeId);
      if (!data.asset?.url) {
        if (data.skipped) {
          throw new Error(`Imagem nao gerada (${data.skipped}).`);
        }
        throw new Error("Imagem nao gerada.");
      }

      setNodes((current) => current.map((node) => (node.id === nodeId ? { ...node, imageAsset: data.asset || null } : node)));
    } catch (assetError) {
      onError(messageFromError(assetError));
    } finally {
      setGeneratingAssetNodeId(null);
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

      router.push(`/course/${courseId}`);
      router.refresh();
    } catch (completeError) {
      onError(messageFromError(completeError));
    } finally {
      setCompleting(false);
    }
  }

  return {
    nodes,
    loadingNodes,
    generatingNodeId,
    generatingAssetNodeId,
    completing,
    allNodesHaveContent,
    handleGenerateNodeContent,
    handleGenerateNodeAsset,
    handleComplete
  };
}
