"use client";

import { useCallback, useEffect, useRef, useState, type TransitionEvent } from "react";
import { STEP_CARD_COMPACT_RESET_MS } from "@/components/step/animation.constants";

type CompactionNode = {
  id: string;
  hasContent: boolean;
};

type UseNodeCardCompactionInput = {
  activeNodeId: string | null;
  nodes: CompactionNode[];
};

export function shouldCompactOnTransitionEnd(input: {
  propertyName: string;
  hasContent: boolean;
  activeNodeId: string | null;
  nodeId: string;
}): boolean {
  if (input.propertyName !== "grid-template-rows") return false;
  if (!input.hasContent) return false;
  if (input.activeNodeId !== input.nodeId) return false;
  return true;
}

export function useNodeCardCompaction(input: UseNodeCardCompactionInput) {
  const [compactedNodeId, setCompactedNodeId] = useState<string | null>(null);
  const compactTimeoutRef = useRef<number | null>(null);

  const clearPendingReset = useCallback(() => {
    if (compactTimeoutRef.current !== null) {
      clearTimeout(compactTimeoutRef.current);
      compactTimeoutRef.current = null;
    }
  }, []);

  const scheduleCompactReset = useCallback(() => {
    clearPendingReset();
    compactTimeoutRef.current = window.setTimeout(() => {
      setCompactedNodeId(null);
      compactTimeoutRef.current = null;
    }, STEP_CARD_COMPACT_RESET_MS);
  }, [clearPendingReset]);

  useEffect(() => {
    return () => {
      clearPendingReset();
    };
  }, [clearPendingReset]);

  useEffect(() => {
    clearPendingReset();

    if (!input.activeNodeId) {
      scheduleCompactReset();
      return;
    }

    const activeNode = input.nodes.find((node) => node.id === input.activeNodeId);
    if (!activeNode?.hasContent) {
      scheduleCompactReset();
      return;
    }

    setCompactedNodeId(null);
  }, [clearPendingReset, input.activeNodeId, input.nodes, scheduleCompactReset]);

  const handleExpandedTransitionEnd = useCallback(
    (inputEvent: {
      event: TransitionEvent<HTMLDivElement>;
      nodeId: string;
      hasContent: boolean;
    }) => {
      const shouldCompact = shouldCompactOnTransitionEnd({
        propertyName: inputEvent.event.propertyName,
        hasContent: inputEvent.hasContent,
        activeNodeId: input.activeNodeId,
        nodeId: inputEvent.nodeId
      });
      if (!shouldCompact) return;
      setCompactedNodeId(inputEvent.nodeId);
    },
    [input.activeNodeId]
  );

  return {
    compactedNodeId,
    handleExpandedTransitionEnd
  };
}
