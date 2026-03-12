import { LessonNodeViewer } from "@/components/lesson/lesson-node-viewer";
import type { LessonContent } from "@/lib/types/lesson";

export function LessonRenderer({ lesson }: { lesson: LessonContent }) {
  return <LessonNodeViewer lesson={lesson} />;
}
