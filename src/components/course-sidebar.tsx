"use client";

import { useState } from "react";
import { CourseLibrary } from "@/components/course-library";

type CourseItem = {
  id: string;
  title: string;
  summary: string;
  orderingMode: "foundational" | "market";
  scope: "small" | "medium" | "large";
  createdAt: string;
  progress: {
    completedSteps: number;
    totalSteps: number;
    percent: number;
  };
};

export function CourseSidebar({ courses }: { courses: CourseItem[] }) {
  const [open, setOpen] = useState(false);
  const motionClass = open ? "translate-x-0" : "translate-x-[300px]";

  return (
    <aside className="pointer-events-none hidden lg:fixed lg:right-0 lg:top-0 lg:block lg:h-screen lg:z-30">
      <div
        className={`pointer-events-auto absolute right-0 top-0 h-full w-[300px] transition-transform duration-300 ease-in-out ${motionClass}`}
      >
        <div className="h-full w-full overflow-y-auto rounded-none rounded-l-3xl border border-zinc-200 border-r-0 bg-white p-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <CourseLibrary courses={courses} />
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={open ? "Fechar cursos" : "Abrir cursos"}
        className={`home-courses-tab pointer-events-auto absolute right-[300px] top-4 z-50 rounded-l-xl border border-r-0 border-zinc-200 bg-white px-2 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-600 shadow-md transition-[transform,background-color] duration-300 ease-in-out hover:bg-zinc-50 [writing-mode:vertical-rl] ${motionClass}`}
      >
        Cursos
      </button>
    </aside>
  );
}
