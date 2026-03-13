"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { LessonContent } from "@/lib/types/lesson";
import type { AIProviderName, LessonNodeItem } from "@/components/step/types";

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

export function useStepLearningFlow(input: UseStepLearningFlowInput) {
  const router = useRouter();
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
    courseId,
    isCompleted,
    isUnlocked,
    onError
  } = input;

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
            content: (node.content?.contentJson as LessonContent | null) ?? null
          }))
        );
      } catch (generationError) {
        onError(generationError instanceof Error ? generationError.message : "Erro inesperado.");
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
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Falha ao gerar conteudo da subetapa.");
      }

      setNodes((current) =>
        current.map((node) =>
          node.id === nodeId ? { ...node, content: (data.content?.contentJson as LessonContent | null) ?? null } : node
        )
      );
      router.refresh();
    } catch (generationError) {
      onError(generationError instanceof Error ? generationError.message : "Erro inesperado.");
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

      router.push(`/course/${courseId}`);
      router.refresh();
    } catch (completeError) {
      onError(completeError instanceof Error ? completeError.message : "Erro inesperado.");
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
