import type { LessonContent } from "@/lib/types/lesson";

export function labelByBlockType(type: LessonContent["blocks"][number]["type"]): string {
  if (type === "example") return "Exemplo";
  if (type === "practice") return "Pratica";
  if (type === "tip") return "Dica";
  if (type === "warning") return "Atencao";
  if (type === "list") return "Lista";
  return "Texto";
}

export function toReadingText(lesson: LessonContent): string {
  const parts: string[] = [lesson.title, lesson.objective];

  lesson.blocks.forEach((block) => {
    const title = block.title?.trim() || labelByBlockType(block.type);
    parts.push(title);

    if (block.type === "list") {
      parts.push(block.items.join(". "));
      return;
    }
    if (block.type === "practice") {
      parts.push(block.instruction);
      return;
    }
    parts.push(block.content);
  });

  return parts.join("\n\n");
}

export function toBlockReadingText(block: LessonContent["blocks"][number]): string {
  if (block.type === "list") return block.items.join(". ");
  if (block.type === "practice") return block.instruction;
  return block.content;
}

